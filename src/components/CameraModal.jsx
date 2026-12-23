import React, { useEffect, useRef, useState } from 'react';
import { drawPhotoWatermark, formatPhotoTimestamp, extractTimeFromWatermarkTimestamp } from '../utils/photoWatermark';

export default function CameraModal({ isOpen, onClose, onCapture }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [facingMode, setFacingMode] = useState('environment'); // 'environment' = kamera belakang
  const [coords, setCoords] = useState(null);
  const [address, setAddress] = useState('Mencari lokasi GPS...');
  const [nowText, setNowText] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);

  // Format waktu WIB real-time
  const formatTimestamp = () => {
    return formatPhotoTimestamp();
  };

  // Update jam setiap detik saat modal terbuka
  useEffect(() => {
    if (!isOpen) return;
    setNowText(formatTimestamp());
    const timer = setInterval(() => {
      setNowText(formatTimestamp());
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  // Ambil koordinat GPS & nama lokasi
  useEffect(() => {
    if (!isOpen) return;

    if (!navigator.geolocation) {
      setAddress('Browser tidak mendukung GPS');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ latitude, longitude });

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
          );
          const data = await res.json();
          const addr = data.address || {};
          const bagianAlamat = [
            addr.road || addr.village || addr.suburb,
            addr.city_district || addr.district,
            addr.city || addr.town || addr.county,
            addr.state,
          ].filter(Boolean);

          setAddress(
            bagianAlamat.length > 0
              ? bagianAlamat.join(', ')
              : data.display_name || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
          );
        } catch {
          setAddress(`Lat: ${latitude.toFixed(6)}, Lon: ${longitude.toFixed(6)}`);
        }
      },
      (err) => {
        if (err.code === 1) {
          setAddress('Izin lokasi ditolak (aktifkan GPS di browser)');
        } else {
          setAddress('Lokasi belum terkunci, pastikan GPS aktif');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isOpen]);

  // Nyalakan kamera saat modal terbuka atau saat ganti kamera depan/belakang
  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    setCameraError('');

    const startCamera = async () => {
      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        setCameraError(
          'Gagal mengakses kamera. Pastikan izin kamera di browser sudah diizinkan.'
        );
      }
    };

    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, facingMode]);

  // Jepret foto + tempel watermark tanggal, jam, dan lokasi
  const handleTakePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;

    setIsCapturing(true);

    const width = video.videoWidth;
    const height = video.videoHeight;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');

    // Jika kamera depan, mirror balik agar teks tidak terbalik
    if (facingMode === 'user') {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, width, height);
    }

    // Siapkan isi watermark (waktu dari watermark desain sendiri)
    const timestamp = formatTimestamp();
    drawPhotoWatermark(ctx, width, height, {
      timestamp,
      address,
      coords,
    });

    canvas.toBlob(
      (blob) => {
        setIsCapturing(false);
        if (!blob) return;

        const fileName = `eviden-kamera-${Date.now()}.jpg`;
        const file = new File([blob], fileName, { type: 'image/jpeg' });
        // Kirim juga waktu watermark agar automation pakai jam dari watermark desain sendiri
        onCapture(file, { watermarkTime: extractTimeFromWatermarkTimestamp(timestamp), timestamp });
        onClose();
      },
      'image/jpeg',
      0.88
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Ambil Foto Eviden Langsung
            </h3>
            <p className="text-xs text-slate-500">
              Tanggal, jam, dan lokasi otomatis tersemat pada foto
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            Tutup
          </button>
        </div>

        {/* Area Preview Kamera */}
        <div className="relative bg-slate-950">
          {cameraError ? (
            <div className="flex h-72 flex-col items-center justify-center p-6 text-center text-sm text-red-300">
              <p>{cameraError}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-80 w-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />

              {/* Overlay info waktu & lokasi secara live */}
              <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-slate-900/70 px-3.5 py-2.5 text-white backdrop-blur-xs">
                {(() => {
                  const [dateText, timeText = nowText] = nowText.split(' • ');
                  return (
                    <>
                      <p className="text-2xl font-bold leading-none tracking-tight">{timeText}</p>
                      {dateText && (
                        <p className="mt-1 text-xs font-semibold text-slate-100">{dateText}</p>
                      )}
                    </>
                  );
                })()}
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-200">{address}</p>
                {coords && (
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    GPS: {coords.latitude.toFixed(6)}, {coords.longitude.toFixed(6)}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Canvas tersembunyi untuk render hasil akhir + watermark */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Tombol Kontrol */}
        <div className="flex items-center justify-between gap-3 bg-slate-50 px-5 py-4">
          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
            }
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Putar Kamera
          </button>

          <button
            type="button"
            disabled={!!cameraError || isCapturing}
            onClick={handleTakePhoto}
            className="flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isCapturing ? 'Memproses Foto...' : 'Jepret & Gunakan Foto'}
          </button>
        </div>
      </div>
    </div>
  );
}