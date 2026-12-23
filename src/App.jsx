import React, { useRef, useState } from 'react';
import { createWatermarkedImageDataUrl, extractTimeFromWatermarkTimestamp } from './utils/photoWatermark';
import {
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  User,
  Image as ImageIcon,
  X,
  ShieldCheck,
  Lock,
  ExternalLink,
  FolderOpen,
  FileSpreadsheet,
  LogOut,
  ArrowLeft,
  KeyRound,
  Eye,
  ZoomIn,
  UserPlus,
  Trash2,
} from 'lucide-react';
import CameraModal from './components/CameraModal';

const EVIDEN_FORM_VIEW_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLScNW-vwlaPLm0l5wyGr9WcIycmpS8MxH1iRJG9TFdV4S4IsEw/viewform';
const EVIDEN_UNIT_DEFAULT = 'UP3 KEDIRI - ULP TULUNGAGUNG';
const DAFTAR_NAMA_PETUGAS_DEFAULT = [
  'ABDI GOGOT',
  'ACHMAD TONI',
  'ADE PUTRO EKO ABU',
  'AGUS BUDIANTO',
  'ALFAN NURCAHYO',
  'ANDREAN FEBIANSAH',
  'ANGGA KURNIAWAN',
  'ANGGA PRASETYO',
  'BAGUS APRIANTO',
  'BUDI SATRIO',
  'DANANG CAKRA',
  'DANI MISHBAHUL',
  'DEDDY ISKANDAR',
  'DEDY NURBIDAYAT',
  'DINI WULANDARI',
  "EDY RIFA'I",
  'EGI DIAN ATARENO',
  'EKO IRIMANTO',
  'EKO WINARNO',
  'ERICH SULISTYONO',
  'FAISA DWI BEKTI',
  'FARID APRILIANO',
  'FENDIKA GALIH',
  'FIKRI JULIANDIKA',
  'FIKRI VONDA SAKILA',
  'FREDI SUSANTO',
  'HENDRA SETYO',
  'HENDRAK SURYA',
  'HENDRIK SETIYO',
  'HUZAEN DWI',
  'IMAM MASRUKIN',
  'JOHAN ARDIANSYAH',
  'KHAFID SYAHROWI',
  'KRISTIAN WAHYUDI',
  'LILIK SRIANI',
  'MOHAMMAD',
  'MUHAMMAD IQBAL',
  'PURNOMO',
  'RUDI TRI AGUNG',
  'SANDI NUR',
  'SETYA DARMAWAN',
  'SUDARMANTO',
  'YANIS RUDIANSYAH',
  'YOYOK PRASTYO',
  'YUNANI SASONGKO',
  'ZAKARIA ADIT',
  'ZENEDINE DANI',
  'DIO',
  'DENI',
  'IMAN',
];
const PETUGAS_STORAGE_KEY = 'sirekap_daftar_nama_petugas';

function normalisasiNamaPetugas(nama) {
  return (nama || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function muatDaftarNamaPetugas() {
  let tambahan = [];
  try {
    const raw = localStorage.getItem(PETUGAS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) tambahan = parsed;
  } catch {
    tambahan = [];
  }
  const merged = [...DAFTAR_NAMA_PETUGAS_DEFAULT, ...tambahan]
    .map(normalisasiNamaPetugas)
    .filter(Boolean);
  return Array.from(new Set(merged)).sort((a, b) => a.localeCompare(b, 'id-ID'));
}

function pecahTanggalEviden(dateStr) {
  const [mm, dd, yyyy] = (dateStr || '').split('/');
  return {
    year: yyyy ? yyyy.trim() : '',
    month: mm ? String(Number(mm)) : '',
    day: dd ? String(Number(dd)) : '',
  };
}

function pecahJamEviden(timeStr) {
  const [hh, min] = (timeStr || '').split(':');
  return {
    hour: hh ? String(Number(hh)) : '',
    minute: min ? String(Number(min)) : '',
  };
}

function keInputDateISO(dateStr) {
  const match = (dateStr || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return '';
  const mm = match[1].padStart(2, '0');
  const dd = match[2].padStart(2, '0');
  const yyyy = match[3];
  return `${yyyy}-${mm}-${dd}`;
}

function dariInputDateISO(isoStr) {
  const match = (isoStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const [, yyyy, mm, dd] = match;
  return `${mm}/${dd}/${yyyy}`;
}

function buatTautanEvidenGoogleForm({
  unit = EVIDEN_UNIT_DEFAULT,
  username = '',
  rating = '5',
  reviewDate = '',
  reviewTime = '',
  reviewText = '',
}) {
  const { year, month, day } = pecahTanggalEviden(reviewDate);
  const { hour, minute } = pecahJamEviden(reviewTime);

  const params = new URLSearchParams();
  params.append('entry.1737447045', unit || EVIDEN_UNIT_DEFAULT);
  params.append('entry.934239349', (username || '').trim());
  params.append('entry.1487866376', String(rating ?? '5'));

  if (hour !== '' && minute !== '') {
    params.append('entry.862220811_hour', hour);
    params.append('entry.862220811_minute', minute);
  }

  if (year !== '' && month !== '' && day !== '') {
    params.append('entry.2094551597_year', year);
    params.append('entry.2094551597_month', month);
    params.append('entry.2094551597_day', day);
  }

  params.append('entry.1644608676', reviewText || '');

  params.append('usp', 'pp_url');
  return `${EVIDEN_FORM_VIEW_URL}?${params.toString()}`;
}

async function ekstrakDataScreenshot(imageBase64) {
  const res = await fetch('/api/extract-rating', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageBase64 }),
  });

  if (!res.ok) {
    throw new Error('Gagal membaca data dari gambar screenshot.');
  }

  return await res.json();
}

export default function App() {
  const [activeView, setActiveView] = useState('petugas');

  const [namaPetugas, setNamaPetugas] = useState('');
  const [isNamaDropdownOpen, setIsNamaDropdownOpen] = useState(false);
  const namaInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });

  const [modalMessage, setModalMessage] = useState(null);
  const [modalType, setModalType] = useState('success');

  const [previewImage, setPreviewImage] = useState(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [daftarNamaPetugas, setDaftarNamaPetugas] = useState(() => muatDaftarNamaPetugas());
  const [namaPetugasBaru, setNamaPetugasBaru] = useState('');
  const [pesanAdmin, setPesanAdmin] = useState(null);

  const ADMIN_CREDENTIALS = {
    username: 'admin-sirekap',
    password: 'sirekap@pln',
  };

  const GAS_URL =
    'https://script.google.com/macros/s/AKfycbwoYMhiWTRvSEViHeSxfpFcqatgVQTbIhLdUDTq8DDFN9zl8pGrfmVO5yygQOAomA_r/exec';
  const GOOGLE_SHEETS_URL =
    'https://docs.google.com/spreadsheets/d/1hPqeWYXWN6kJXHBhDHPhRoDEt-B5RTOWgIeDRDhThOw/edit?usp=sharing';
  const GOOGLE_DRIVE_URL =
    'https://drive.google.com/drive/folders/1gIt1Suh_QBwrV14n2x_VZh7oM1mxC8Zn?usp=sharing';
  const filteredNamaPetugas = daftarNamaPetugas.filter((nama) =>
    nama.toLocaleLowerCase('id-ID').includes(namaPetugas.trim().toLocaleLowerCase('id-ID'))
  );

  const isNamaPetugasValid = daftarNamaPetugas.includes(normalisasiNamaPetugas(namaPetugas));

  const processImageFile = (file, options = {}) => {
    const { skipExtract = false, addWatermark = false, watermarkTime: presetWatermarkTime = '' } = options;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const fileId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const base64Url = reader.result;

      setSelectedFiles((prev) => [
        ...prev,
        {
          id: fileId,
          file,
          previewUrl: base64Url,
          isExtracting: !skipExtract,
          isWatermarking: addWatermark,
          watermarkError: '',
          username: '',
          rating: '5',
          reviewDate: '',
          // Untuk foto kamera: jam langsung dari watermark desain sendiri (meta kamera).
          // Untuk foto upload: akan diisi saat watermark kita selesai dibuat.
          reviewTime: presetWatermarkTime || '',
          watermarkTime: presetWatermarkTime || '', // sumber jam utama: watermark desain sendiri
          reviewText: '',
        },
      ]);

      if (addWatermark) {
        // Keep AI extraction on the original image so the watermark cannot cover rating text.
        // Waktu diambil dari hasil watermark yang kita generate sendiri (bukan dari sumber lain).
        createWatermarkedImageDataUrl(file)
          .then(({ dataUrl: watermarkedImage, timestamp }) => {
            const watermarkTime = extractTimeFromWatermarkTimestamp(timestamp);
            setSelectedFiles((prev) =>
              prev.map((item) =>
                item.id === fileId
                  ? {
                      ...item,
                      previewUrl: watermarkedImage,
                      isWatermarking: false,
                      watermarkTime,
                      // Untuk foto upload (pakai watermark desain sendiri), jam diisi dari watermark kita.
                      reviewTime: watermarkTime || item.reviewTime,
                    }
                  : item
              )
            );
          })
          .catch((err) => {
            console.error('Pemberian watermark gagal:', err);
            setSelectedFiles((prev) =>
              prev.map((item) =>
                item.id === fileId
                  ? {
                      ...item,
                      isWatermarking: false,
                      watermarkError: 'Watermark gagal dibuat. Hapus foto ini lalu coba unggah ulang.',
                    }
                  : item
              )
            );
          });
      }

      if (skipExtract) return;

      try {
        const hasil = await ekstrakDataScreenshot(base64Url);
        setSelectedFiles((prev) =>
          prev.map((item) => {
            if (item.id !== fileId) return item;
            // Sumber jam/waktu utama: watermark desain sendiri (bukan hasil ekstraksi/ sumber lain).
            // Hasil ekstraksi hanya dipakai sebagai fallback bila watermarkTime belum tersedia.
            const finalReviewTime = item.watermarkTime || hasil.reviewTime || item.reviewTime || '';
            return {
              ...item,
              isExtracting: false,
              username: hasil.username || '',
              rating: hasil.rating ? String(hasil.rating) : '5',
              reviewDate: hasil.reviewDate || '',
              reviewTime: finalReviewTime,
              reviewText: hasil.reviewText || '',
            };
          })
        );
      } catch (err) {
        console.error('Ekstraksi gagal:', err);
        setSelectedFiles((prev) =>
          prev.map((item) =>
            item.id === fileId ? { ...item, isExtracting: false } : item
          )
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      files.forEach((file) =>
        processImageFile(file, { skipExtract: false, addWatermark: true })
      );
    }
    e.target.value = '';
  };

const handleCameraCapture = (capturedFile, meta = {}) => {
  processImageFile(capturedFile, { skipExtract: false, watermarkTime: meta.watermarkTime || '' });
};

  const handleUpdateFileField = (idToUpdate, field, value) => {
    setSelectedFiles((prev) =>
      prev.map((item) =>
        item.id === idToUpdate ? { ...item, [field]: value } : item
      )
    );
  };

  const handleRemoveFile = (idToRemove) => {
    setSelectedFiles((prev) => prev.filter((item) => item.id !== idToRemove));
  };

  const handleClearAllFiles = () => {
    setSelectedFiles([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!namaPetugas.trim()) {
      setModalType('error');
      setModalMessage('Silakan isi nama petugas terlebih dahulu!');
      return;
    }

    if (!isNamaPetugasValid) {
      setModalType('error');
      setModalMessage('Pilih nama petugas dari daftar yang tersedia.');
      setIsNamaDropdownOpen(true);
      namaInputRef.current?.focus();
      return;
    }

    if (selectedFiles.length === 0) {
      setModalType('error');
      setModalMessage('Silakan pilih atau ambil minimal satu foto dokumentasi!');
      return;
    }

    if (selectedFiles.some((item) => item.isExtracting || item.isWatermarking)) {
      setModalType('error');
      setModalMessage('Tunggu proses watermark dan baca otomatis screenshot selesai terlebih dahulu.');
      return;
    }

    if (selectedFiles.some((item) => item.watermarkError)) {
      setModalType('error');
      setModalMessage('Ada foto yang belum berhasil diberi watermark. Hapus foto tersebut lalu unggah ulang.');
      return;
    }

    setLoading(true);
    const totalFiles = selectedFiles.length;
    setUploadProgress({ current: 0, total: totalFiles });
    const cleanName = namaPetugas.trim().toUpperCase();

    let queuedEvidenCount = 0;

    try {
      for (let i = 0; i < totalFiles; i++) {
        setUploadProgress({ current: i + 1, total: totalFiles });
        const item = selectedFiles[i];
        const eviden = {
          unit: EVIDEN_UNIT_DEFAULT,
          username: item.username,
          rating: item.rating || '5',
          reviewDate: item.reviewDate,
          reviewTime: item.reviewTime,
          reviewText: item.reviewText,
          formUrl: buatTautanEvidenGoogleForm({
            unit: EVIDEN_UNIT_DEFAULT,
            username: item.username,
            rating: item.rating || '5',
            reviewDate: item.reviewDate,
            reviewTime: item.reviewTime,
            reviewText: item.reviewText,
          }),
        };

        const payload = {
          token: 'pln-sirekap-2026-a8F3kL9pQ2xZ7mN4vB6c',
          nama: cleanName,
          filename: `${cleanName}_${Date.now()}_${i + 1}.jpg`,
          filedata: item.previewUrl,
          eviden,
        };

        await fetch(GAS_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        queuedEvidenCount += 1;
      }

      setLoading(false);
      setUploadProgress({ current: 0, total: 0 });
      setModalType('success');

      setModalMessage(
        `${totalFiles} foto lapangan atas nama ${cleanName} sudah dikirim untuk disimpan ke Drive/Sheets. ${queuedEvidenCount} foto masuk ke antrean Google Sheets untuk diproses admin. Petugas tidak perlu membuka Google Form.`
      );
      setSelectedFiles([]);
      setNamaPetugas('');
      setIsNamaDropdownOpen(false);
    } catch (err) {
      setLoading(false);
      setUploadProgress({ current: 0, total: 0 });
      setModalType('error');
      setModalMessage('Terjadi kesalahan saat mengirim data: ' + err.toString());
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (
      username.trim().toLowerCase() === ADMIN_CREDENTIALS.username &&
      password === ADMIN_CREDENTIALS.password
    ) {
      setLoginError('');
      setUsername('');
      setPassword('');
      setPesanAdmin(null);
      setActiveView('admin');
    } else {
      setLoginError('Username atau password admin tidak sesuai.');
    }
  };

  const handleTambahPetugas = (e) => {
    e.preventDefault();
    const namaBaru = normalisasiNamaPetugas(namaPetugasBaru);
    if (!namaBaru) {
      setPesanAdmin({ type: 'error', text: 'Nama petugas baru tidak boleh kosong.' });
      return;
    }
    if (daftarNamaPetugas.includes(namaBaru)) {
      setPesanAdmin({ type: 'error', text: 'Nama petugas sudah ada di daftar.' });
      return;
    }
    const next = [...daftarNamaPetugas, namaBaru].sort((a, b) => a.localeCompare(b, 'id-ID'));
    setDaftarNamaPetugas(next);
    try {
      const tambahan = next.filter((n) => !DAFTAR_NAMA_PETUGAS_DEFAULT.map(normalisasiNamaPetugas).includes(n));
      localStorage.setItem(PETUGAS_STORAGE_KEY, JSON.stringify(tambahan));
    } catch {
      // abaikan jika storage tidak tersedia
    }
    setNamaPetugasBaru('');
    setPesanAdmin({ type: 'success', text: `Petugas "${namaBaru}" berhasil ditambahkan.` });
  };

  const handleHapusPetugas = (nama) => {
    const isDefault = DAFTAR_NAMA_PETUGAS_DEFAULT.map(normalisasiNamaPetugas).includes(nama);
    if (isDefault) {
      setPesanAdmin({ type: 'error', text: 'Nama bawaan sistem tidak bisa dihapus dari sini.' });
      return;
    }
    const next = daftarNamaPetugas.filter((n) => n !== nama);
    setDaftarNamaPetugas(next);
    try {
      const tambahan = next.filter((n) => !DAFTAR_NAMA_PETUGAS_DEFAULT.map(normalisasiNamaPetugas).includes(n));
      localStorage.setItem(PETUGAS_STORAGE_KEY, JSON.stringify(tambahan));
    } catch {
      // abaikan
    }
    setPesanAdmin({ type: 'success', text: `Petugas "${nama}" dihapus.` });
  };

  const handleLogout = () => {
    setActiveView('petugas');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-blue-50 to-slate-100 font-sans text-slate-800 flex flex-col">
      <header className="bg-[#0F5298] text-white shadow-md sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div
            onClick={() => setActiveView('petugas')}
            className="flex items-center gap-3 cursor-pointer"
          >
            <img
              src="/logoplnremove.png"
              alt="Logo PLN"
              className="h-10 w-auto object-contain"
            />
            <div>
              <h1 className="font-bold text-base sm:text-lg tracking-tight leading-none">
                PT PLN ULP TULUNGAGUNG
              </h1>
              <p className="text-[11px] text-sky-200 font-medium mt-0.5">
                Rekapan Dokumentasi Petugas
              </p>
            </div>
          </div>

          <div>
            {activeView === 'petugas' && (
              <button
                onClick={() => {
                  setLoginError('');
                  setActiveView('login');
                }}
                className="flex items-center gap-1.5 bg-[#1665B8] hover:bg-[#1E75D1] text-sky-50 text-xs font-semibold px-3.5 py-2 rounded-xl border border-sky-400/30 transition-all shadow-xs"
              >
                <Lock className="w-3.5 h-3.5 text-yellow-300" />
                <span>Admin</span>
              </button>
            )}

            {activeView === 'login' && (
              <button
                onClick={() => setActiveView('petugas')}
                className="flex items-center gap-1.5 bg-[#1665B8] hover:bg-[#1E75D1] text-sky-50 text-xs font-semibold px-3.5 py-2 rounded-xl border border-sky-400/30 transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            )}

            {activeView === 'admin' && (
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition-all shadow-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl">
          {activeView === 'petugas' && (
            <div className="bg-white rounded-3xl shadow-xl shadow-blue-900/5 border border-blue-100/80 overflow-hidden">
              <div className="bg-gradient-to-r from-[#1665B8] to-[#2B7FD9] px-6 sm:px-8 py-6 text-white relative overflow-hidden">
                <div className="relative z-10">
                  <span className="inline-block bg-yellow-400 text-[#0F5298] text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-2 shadow-sm">
                    UNGGAH HARIAN
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                    Laporan Foto Eviden Petugas
                  </h2>
                  <p className="text-sky-100 text-xs sm:text-sm mt-1">
                    Input nama petugas dan unggah bukti foto untuk rekap otomatis ke Drive &amp; Sheets.
                  </p>
                </div>
                <div className="absolute -right-8 -bottom-10 w-36 h-36 rounded-full bg-white/10 pointer-events-none"></div>
                <div className="absolute right-12 -top-10 w-24 h-24 rounded-full bg-yellow-400/15 pointer-events-none"></div>
              </div>

              <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Nama Petugas
                  </label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-[#1665B8] transition-colors">
                      <User className="w-5 h-5" />
                    </div>
                    <input
                      ref={namaInputRef}
                      type="text"
                      value={namaPetugas}
                      onFocus={() => setIsNamaDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setIsNamaDropdownOpen(false), 150)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setIsNamaDropdownOpen(false);
                      }}
                      onChange={(e) => {
                        setNamaPetugas(e.target.value);
                        setIsNamaDropdownOpen(true);
                      }}
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={isNamaDropdownOpen}
                      aria-controls="nama-petugas-options"
                      placeholder="Ketik atau pilih nama petugas..."
                      autoComplete="off"
                      className="w-full pl-11 pr-4 py-3.5 bg-slate-50/70 border border-slate-200 rounded-2xl text-slate-800 font-medium placeholder:text-slate-400 placeholder:font-normal focus:bg-white focus:border-[#1665B8] focus:ring-4 focus:ring-blue-500/10 outline-none transition-all uppercase"
                    />
                    {isNamaDropdownOpen && (
                      <ul
                        id="nama-petugas-options"
                        role="listbox"
                        className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                      >
                        {filteredNamaPetugas.length > 0 ? (
                          filteredNamaPetugas.map((nama) => (
                            <li key={nama} role="option" aria-selected={nama === namaPetugas}>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setNamaPetugas(nama);
                                  setIsNamaDropdownOpen(false);
                                }}
                                className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-blue-50 hover:text-[#0F5298]"
                              >
                                {nama}
                              </button>
                            </li>
                          ))
                        ) : (
                          <li className="px-4 py-2 text-sm text-slate-500">
                            Nama tidak tersedia. Pilih dari daftar.
                          </li>
                        )}
                      </ul>
                    )}
                    {namaPetugas.trim() && !isNamaPetugasValid && (
                      <p className="mt-2 text-xs font-medium text-red-600">
                        Pilih nama dari daftar, tidak bisa input nama baru.
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-semibold text-slate-700">
                      Foto Dokumentasi {selectedFiles.length > 0 && `(${selectedFiles.length} foto)`}
                    </label>
                    <span className="text-xs text-slate-400">Kamera langsung atau galeri HP</span>
                  </div>

                  {selectedFiles.length === 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setIsCameraOpen(true)}
                        className="group cursor-pointer flex flex-col items-center justify-center p-6 border-2 border-dashed border-blue-300 bg-blue-50/60 hover:bg-blue-50 hover:border-[#1665B8] rounded-2xl transition-all text-center"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-white text-[#1665B8] shadow-sm border border-blue-100 flex items-center justify-center mb-2.5 group-hover:scale-105 group-hover:bg-[#1665B8] group-hover:text-white transition-all">
                          <Camera className="w-6 h-6" />
                        </div>
                        <span className="text-sm font-semibold text-[#0F5298]">
                          Kamera Langsung
                        </span>
                        <span className="text-[11px] text-slate-500 mt-1">
                          Stempel waktu & titik lokasi otomatis
                        </span>
                      </button>

                      <label className="group cursor-pointer flex flex-col items-center justify-center p-6 border-2 border-dashed border-sky-200 bg-sky-50/40 hover:bg-sky-50 hover:border-[#1665B8] rounded-2xl transition-all text-center">
                        <div className="w-12 h-12 rounded-2xl bg-white text-[#1665B8] shadow-sm border border-sky-100 flex items-center justify-center mb-2.5 group-hover:scale-105 group-hover:bg-[#1665B8] group-hover:text-white transition-all">
                          <ImageIcon className="w-6 h-6" />
                        </div>
                        <span className="text-sm font-semibold text-slate-700 group-hover:text-[#1665B8] transition-colors">
                          Upload dari HP
                        </span>
                        <span className="text-[11px] text-slate-500 mt-1">
                          Pilih satu atau beberapa foto dari galeri
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 shadow-inner space-y-4">
                      <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                        {selectedFiles.map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-white border border-slate-200 p-3 space-y-2.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewImage({
                                      url: item.previewUrl,
                                      title: `Foto #${idx + 1}${item.username ? ` • ${item.username}` : ''}`,
                                    })
                                  }
                                  title="Klik untuk memperbesar foto"
                                  className="relative group w-12 h-12 rounded-lg overflow-hidden border border-slate-200 hover:border-[#1665B8] flex-shrink-0 focus:outline-none focus:ring-2 focus:ring-[#1665B8]"
                                >
                                  <img
                                    src={item.previewUrl}
                                    alt={`Pratinjau ${idx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                    <ZoomIn className="w-4 h-4" />
                                  </span>
                                </button>
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-slate-700 block truncate">
                                    Foto #{idx + 1}
                                  </span>
                                  {item.isWatermarking && (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-[#1665B8] font-medium">
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                      Menambahkan watermark...
                                    </span>
                                  )}
                                  {item.isExtracting && (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-[#1665B8] font-medium">
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                      Membaca data screenshot...
                                    </span>
                                  )}
                                  {!item.isWatermarking && !item.isExtracting && !item.watermarkError && (
                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                      <span className="text-[11px] text-emerald-700 font-medium">
                                        Cek / sesuaikan data eviden
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewImage({
                                            url: item.previewUrl,
                                            title: `Foto #${idx + 1}${item.username ? ` • ${item.username}` : ''}`,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1665B8] hover:underline"
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>Lihat Foto</span>
                                      </button>
                                    </div>
                                  )}
                                  {item.watermarkError && (
                                    <span className="block text-[11px] text-rose-600">
                                      {item.watermarkError}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveFile(item.id)}
                                title="Hapus foto ini"
                                className="bg-slate-100 hover:bg-red-600 text-slate-600 hover:text-white p-1.5 rounded-full transition-colors flex-shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <input
                                type="text"
                                value={item.username}
                                disabled={item.isExtracting}
                                onChange={(e) =>
                                  handleUpdateFileField(item.id, 'username', e.target.value)
                                }
                                placeholder={
                                  item.isExtracting ? 'Memuat username...' : 'Username pengulas'
                                }
                                className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 disabled:opacity-60 focus:bg-white focus:border-[#1665B8] outline-none"
                              />
                              <input
                                type="text"
                                value={item.rating}
                                disabled={item.isExtracting}
                                onChange={(e) =>
                                  handleUpdateFileField(item.id, 'rating', e.target.value)
                                }
                                placeholder={
                                  item.isExtracting ? 'Memuat rating...' : 'Rating (misal: 5)'
                                }
                                className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 disabled:opacity-60 focus:bg-white focus:border-[#1665B8] outline-none"
                              />

                              <input
                                type="date"
                                value={keInputDateISO(item.reviewDate)}
                                disabled={item.isExtracting}
                                onChange={(e) =>
                                  handleUpdateFileField(
                                    item.id,
                                    'reviewDate',
                                    dariInputDateISO(e.target.value)
                                  )
                                }
                                aria-label="Tanggal"
                                className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 disabled:opacity-60 focus:bg-white focus:border-[#1665B8] outline-none"
                              />

                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={5}
                                value={item.reviewTime}
                                disabled={item.isExtracting}
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 4);
                                  const formatted =
                                    digits.length > 2
                                      ? `${digits.slice(0, 2)}:${digits.slice(2)}`
                                      : digits;
                                  handleUpdateFileField(item.id, 'reviewTime', formatted);
                                }}
                                placeholder={
                                  item.isExtracting ? 'Memuat jam...' : 'Jam (HH:mm) • contoh 11:24'
                                }
                                className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 placeholder:text-slate-400 disabled:opacity-60 focus:bg-white focus:border-[#1665B8] outline-none"
                              />

                              <input
                                type="text"
                                value={item.reviewText}
                                disabled={item.isExtracting}
                                onChange={(e) =>
                                  handleUpdateFileField(item.id, 'reviewText', e.target.value)
                                }
                                placeholder={
                                  item.isExtracting ? 'Memuat isi ulasan...' : 'Isi ulasan'
                                }
                                className="sm:col-span-2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 disabled:opacity-60 focus:bg-white focus:border-[#1665B8] outline-none"
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-xs">
                        <button
                          type="button"
                          onClick={handleClearAllFiles}
                          className="text-rose-600 hover:underline font-medium"
                        >
                          Hapus Semua
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsCameraOpen(true)}
                            className="inline-flex items-center gap-1.5 bg-[#1665B8] hover:bg-[#0F5298] text-white font-semibold px-3 py-1.5 rounded-lg transition-colors"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>+ Kamera</span>
                          </button>
                          <label className="inline-flex items-center gap-1.5 bg-sky-100/80 hover:bg-sky-200/80 text-[#0F5298] font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors">
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>+ Galeri HP</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={handleFileChange}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#1665B8] hover:bg-[#0F5298] active:scale-[0.99] text-white font-bold py-4 px-6 rounded-2xl shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin text-yellow-300" />
                        <span>
                          Mengunggah Foto {uploadProgress.current} dari {uploadProgress.total}...
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-5 h-5 text-yellow-300" />
                        <span>
                          Kirim {selectedFiles.length > 0 ? `${selectedFiles.length} ` : ''}Laporan Foto
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              <div className="bg-slate-50/80 px-6 py-3.5 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-[#1665B8]" />
                <span>Terhubung langsung dengan Google Drive &amp; Sheets Rekapan</span>
              </div>
            </div>
          )}

          {activeView === 'login' && (
            <div className="bg-white rounded-3xl shadow-xl shadow-blue-900/5 border border-blue-100/80 overflow-hidden max-w-md mx-auto">
              <div className="bg-gradient-to-r from-[#0F5298] to-[#1665B8] px-6 py-6 text-white text-center">
                <div className="w-12 h-12 rounded-2xl bg-yellow-400 text-[#0F5298] flex items-center justify-center mx-auto mb-3 shadow-md">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold tracking-tight">Login Administrator</h2>
                <p className="text-sky-100 text-xs mt-1">
                  Masuk untuk mengakses tautan rekapan Sheets &amp; Drive
                </p>
              </div>

              <form onSubmit={handleAdminLogin} className="p-6 sm:p-8 space-y-5">
                {loginError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-600 text-xs font-medium px-4 py-3 rounded-xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Username
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username admin"
                      required
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-[#1665B8] focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      required
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-[#1665B8] focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#1665B8] hover:bg-[#0F5298] text-white font-bold py-3.5 px-6 rounded-xl shadow-lg shadow-blue-600/20 transition-all text-sm mt-2"
                >
                  Masuk ke Panel Admin
                </button>
              </form>
            </div>
          )}

          {activeView === 'admin' && (
            <div className="bg-white rounded-3xl shadow-xl shadow-blue-900/5 border border-blue-100/80 overflow-hidden">
              <div className="bg-gradient-to-r from-[#0F5298] to-[#1665B8] px-6 sm:px-8 py-6 text-white">
                <span className="inline-block bg-yellow-400 text-[#0F5298] text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-2">
                  PANEL ADMINISTRATOR
                </span>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Pusat Akses Rekapan
                </h2>
                <p className="text-sky-100 text-xs sm:text-sm mt-1">
                  Akses langsung dokumen Google Sheets rekapitulasi dan folder penyimpanan Google Drive.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-4">
                <a
                  href={GOOGLE_SHEETS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between p-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 hover:border-emerald-400 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                      <FileSpreadsheet className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 group-hover:text-emerald-700 transition-colors">
                        Google Sheets Rekapan
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Lihat log &amp; rekapitulasi unggahan petugas
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="w-5 h-5 text-emerald-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </a>

                <a
                  href={GOOGLE_DRIVE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between p-5 rounded-2xl border border-sky-200 bg-sky-50/40 hover:bg-sky-50 hover:border-[#1665B8] transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#1665B8] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                      <FolderOpen className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 group-hover:text-[#0F5298] transition-colors">
                        Google Drive Dokumentasi
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Buka folder penyimpanan file foto lapangan
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="w-5 h-5 text-[#1665B8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </a>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
                  <div className="flex items-center gap-2 mb-1">
                    <UserPlus className="w-4 h-4 text-amber-700" />
                    <h3 className="font-bold text-slate-800">Daftar Nama Petugas</h3>
                  </div>
                  <p className="text-xs text-slate-500 mb-4">
                    Tambah nama baru agar muncul di pilihan petugas. Nama tersimpan di browser ini.
                  </p>

                  {pesanAdmin && (
                    <div className={`mb-3 rounded-lg px-3 py-2 text-xs font-medium ${pesanAdmin.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>
                      {pesanAdmin.text}
                    </div>
                  )}

                  <form onSubmit={handleTambahPetugas} className="flex gap-2 mb-4">
                    <input
                      type="text"
                      value={namaPetugasBaru}
                      onChange={(e) => setNamaPetugasBaru(e.target.value)}
                      placeholder="Nama petugas baru..."
                      className="flex-1 min-w-0 px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:border-[#1665B8] focus:ring-4 focus:ring-blue-500/10 outline-none uppercase"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 bg-[#1665B8] hover:bg-[#0F5298] text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors shrink-0"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Tambah</span>
                    </button>
                  </form>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                    {daftarNamaPetugas.map((nama) => {
                      const isDefault = DAFTAR_NAMA_PETUGAS_DEFAULT.map(normalisasiNamaPetugas).includes(nama);
                      return (
                        <div key={nama} className="flex items-center justify-between gap-2 px-3 py-2">
                          <span className="text-xs font-medium text-slate-700 truncate">{nama}</span>
                          {isDefault ? (
                            <span className="text-[10px] text-slate-400 shrink-0">bawaan</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleHapusPetugas(nama)}
                              className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-700 hover:underline shrink-0"
                              title="Hapus nama ini"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">Total: {daftarNamaPetugas.length} petugas</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="bg-white/90 border-t border-blue-100 py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <span>SI-REKAP • PT PLN ULP Tulungagung</span>
          <span>© 2026 Rekapan Dokumentasi Eviden • Developed by PKL SKOMDA 2026</span>
        </div>
      </footer>

      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handleCameraCapture}
      />

      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
              <span className="text-xs font-bold text-slate-700 truncate">
                {previewImage.title}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors"
                title="Tutup pratinjau"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-900 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {modalMessage && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 text-center space-y-4">
            <div
              className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
                modalType === 'success'
                  ? 'bg-emerald-100 text-emerald-600'
                  : 'bg-rose-100 text-rose-600'
              }`}
            >
              {modalType === 'success' ? (
                <CheckCircle2 className="w-8 h-8" />
              ) : (
                <AlertCircle className="w-8 h-8" />
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">
                {modalType === 'success' ? 'Berhasil Dikirim' : 'Perhatian'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                {modalMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalMessage(null)}
              className="w-full bg-[#1665B8] hover:bg-[#0F5298] text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}