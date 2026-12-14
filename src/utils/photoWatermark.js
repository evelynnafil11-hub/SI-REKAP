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

  const fontSize = Math.max(18, Math.round(width * 0.025));
  const lineHeight = Math.round(fontSize * 1.4);
  const timestampFontSize = Math.round(fontSize * 1.3);
  const timestampLineHeight = Math.round(timestampFontSize * 1.4);
  const padding = Math.round(fontSize * 0.9);
  const boxMaxWidth = width - padding * 2;

  ctx.font = `600 ${fontSize}px sans-serif`;

  const wrappedLocation = wrapTextLines(ctx, locationLine, boxMaxWidth - padding * 2);
  const detailLines = [...wrappedLocation, coordLine];
  const boxHeight = timestampLineHeight + detailLines.length * lineHeight + padding * 1.4;
  const boxY = height - boxHeight - padding;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
  ctx.beginPath();
  ctx.roundRect(padding, boxY, boxMaxWidth, boxHeight, 12);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${timestampFontSize}px sans-serif`;
  ctx.fillText(timestamp, padding * 1.8, boxY + padding * 0.7);

  ctx.font = `600 ${fontSize}px sans-serif`;
  detailLines.forEach((line, idx) => {
    ctx.fillText(
      line,
      padding * 1.8,
      boxY + padding * 0.7 + timestampLineHeight + idx * lineHeight
    );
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

    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    drawPhotoWatermark(ctx, canvas.width, canvas.height, {
      timestamp: formatPhotoTimestamp(),
      ...location,
    });

    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
