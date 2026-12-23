export function formatPhotoTimestamp(date = new Date()) {
  const tanggal = date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const jam = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${tanggal} • ${jam} WIB`;
}

// Ambil "HH:mm" dari timestamp watermark kita (format: "16 Desember 2026 • 08:43:54 WIB")
export function extractTimeFromWatermarkTimestamp(timestamp = '') {
  if (typeof timestamp !== 'string') return '';
  const match = timestamp.match(/(\d{2}):(\d{2})(?::\d{2})?/);
  if (!match) return '';
  return `${match[1]}:${match[2]}`;
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';

  words.forEach((word) => {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  });
  if (currentLine) lines.push(currentLine);
  return lines;
}

export function drawPhotoWatermark(ctx, width, height, { timestamp, address, coords }) {
  const coordLine = coords
    ? `GPS: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`
    : 'GPS: Koordinat tidak tersedia';
  const locationLine = `Lokasi: ${address}`;

  const baseFontSize = Math.max(16, Math.round(width * 0.022));
  const detailFontSize = baseFontSize;
  const detailLineHeight = Math.round(detailFontSize * 1.45);
  const dateFontSize = Math.round(baseFontSize * 1.15);
  const dateLineHeight = Math.round(dateFontSize * 1.4);
  const timeFontSize = Math.round(baseFontSize * 3.4);
  const padding = Math.round(baseFontSize * 0.9);
  const boxMaxWidth = width - padding * 2;
  const textMaxWidth = boxMaxWidth - padding * 2;
  const [dateText, timeText = timestamp] = timestamp.split(' • ');

  // Bungkus teks detail/lokasi sesuai lebar box
  ctx.font = `500 ${detailFontSize}px sans-serif`;
  const wrappedLocation = wrapTextLines(ctx, locationLine, textMaxWidth);

  // Siapkan tanggal
  ctx.font = `600 ${dateFontSize}px sans-serif`;
  const wrappedDate = dateText ? wrapTextLines(ctx, dateText, textMaxWidth) : [];

  // Jadikan waktu sebagai elemen paling besar (hero), dengan penyesuaian jika terlalu lebar
  ctx.font = `700 ${timeFontSize}px sans-serif`;
  const measuredTimeWidth = ctx.measureText(timeText).width;
  const fittedTimeFontSize = measuredTimeWidth > textMaxWidth
    ? Math.max(Math.round(baseFontSize * 1.8), Math.floor(timeFontSize * (textMaxWidth / measuredTimeWidth)))
    : timeFontSize;
  const timeLineHeight = Math.round(fittedTimeFontSize * 1.15);

  const detailLines = [...wrappedLocation, coordLine];
  const gapAfterTime = Math.round(baseFontSize * 0.25);
  const gapAfterDate = Math.round(baseFontSize * 0.2);
  const boxHeight =
    padding * 1.4 +
    timeLineHeight +
    gapAfterTime +
    wrappedDate.length * dateLineHeight +
    gapAfterDate +
    detailLines.length * detailLineHeight;
  const boxY = height - boxHeight - padding;

  // Latar belakang watermark
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(padding, boxY, boxMaxWidth, boxHeight, 12);
  ctx.fill();

  // Teks watermark: WAKTU paling besar, lalu tanggal, lalu lokasi/detail
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  const textX = padding * 1.8;
  let textY = boxY + padding * 0.7;

  ctx.font = `700 ${fittedTimeFontSize}px sans-serif`;
  ctx.fillText(timeText, textX, textY);
  textY += timeLineHeight + gapAfterTime;

  ctx.font = `600 ${dateFontSize}px sans-serif`;
  wrappedDate.forEach((line) => {
    ctx.fillText(line, textX, textY);
    textY += dateLineHeight;
  });
  textY += gapAfterDate;

  ctx.font = `500 ${detailFontSize}px sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  detailLines.forEach((line) => {
    ctx.fillText(line, textX, textY);
    textY += detailLineHeight;
  });
}

function getCurrentLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ coords: null, address: 'Browser tidak mendukung GPS' });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const locationCoords = {
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
        const fallbackAddress = `Lat: ${coords.latitude.toFixed(6)}, Lon: ${coords.longitude.toFixed(6)}`;

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude}&lon=${coords.longitude}`
          );
          if (!response.ok) throw new Error('Gagal mendapatkan nama lokasi.');

          const data = await response.json();
          const addr = data.address || {};
          const bagianAlamat = [
            addr.road || addr.village || addr.suburb,
            addr.city_district || addr.district,
            addr.city || addr.town || addr.county,
            addr.state,
          ].filter(Boolean);

          resolve({
            coords: locationCoords,
            address:
              bagianAlamat.length > 0
                ? bagianAlamat.join(', ')
                : data.display_name || fallbackAddress,
          });
        } catch {
          resolve({ coords: locationCoords, address: fallbackAddress });
        }
      },
      (error) => {
        resolve({
          coords: null,
          address:
            error.code === 1
              ? 'Izin lokasi ditolak (aktifkan GPS di browser)'
              : 'Lokasi belum terkunci, pastikan GPS aktif',
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  });
}

export async function createWatermarkedImageDataUrl(file) {
  const location = await getCurrentLocation();
  const imageUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Gagal memuat foto untuk diberi watermark.'));
      element.src = imageUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak dapat memproses watermark foto.');

    const timestamp = formatPhotoTimestamp();
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    drawPhotoWatermark(ctx, canvas.width, canvas.height, {
      timestamp,
      ...location,
    });

    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.88),
      timestamp,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
