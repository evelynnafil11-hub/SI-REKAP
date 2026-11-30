const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function callGeminiWithRetry(modelName, apiKey, payload, maxRetries = 1) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  let lastErrText = '';
  let lastStatus = 502;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(7000),
      });

      if (res.ok) {
        return { ok: true, data: await res.json() };
      }

      lastStatus = res.status;
      lastErrText = await res.text();
      const isTemporary = res.status === 503 || res.status === 429 || res.status >= 500;
      if (!isTemporary || attempt === maxRetries) {
        return { ok: false, status: res.status, detail: lastErrText };
      }

      await sleep(500);
    } catch (err) {
      lastStatus = 504;
      lastErrText =
        err?.name === 'TimeoutError'
          ? 'Permintaan ke Gemini API timeout.'
          : err?.message || String(err);
      if (attempt === maxRetries) {
        return { ok: false, status: lastStatus, detail: lastErrText };
      }
      await sleep(500);
    }
  }

  return { ok: false, status: lastStatus, detail: lastErrText };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum diatur di environment.' });
  }

  try {
    const { image } = req.body || {};
    if (!image || typeof image !== 'string') {
      return res.status(400).json({ error: 'Data gambar (image) wajib dikirim.' });
    }

    const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    const mimeType = match ? match[1] : 'image/jpeg';
    const base64Data = match ? match[2] : image;

    const prompt = `
Analisis gambar screenshot rating/ulasan aplikasi PLN Mobile di Play Store/App Store.
Ekstrak informasi berikut dan kembalikan HANYA dalam format JSON valid (tanpa markdown \`\`\`json):
{
  "username": "nama pengguna pemberi ulasan persis seperti tertulis di gambar, atau string kosong jika tidak ada",
  "rating": "angka bintang rating (1-5), default '5' jika terlihat bintang 5",
  "reviewDate": "tanggal ulasan dalam format mm/dd/yyyy (contoh: '11/20/2026'), atau string kosong jika tidak jelas",
  "reviewTime": "jam ulasan dalam format 24-jam HH:mm (contoh: '11:24'), atau string kosong jika tidak tercantum di screenshot",
  "reviewText": "teks isi ulasan pengulas, atau string kosong jika tidak ada teks ulasan"
}
`.trim();

    const payload = {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    };

    const models = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
    let geminiResult = null;

    for (const modelName of models) {
      geminiResult = await callGeminiWithRetry(modelName, apiKey, payload, 1);
      if (geminiResult.ok) break;
    }

    if (!geminiResult?.ok) {
      return res.status(502).json({
        error: 'Gagal memanggil Gemini API',
        detail: geminiResult?.detail || 'Unknown error',
      });
    }

    const rawText =
      geminiResult.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

    let parsed = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const cleaned = rawText.replace(/```json|```/g, '').trim();
      parsed = JSON.parse(cleaned);
    }

    return res.status(200).json({
      username: typeof parsed.username === 'string' ? parsed.username.trim() : '',
      rating: parsed.rating ? String(parsed.rating).trim() : '5',
      reviewDate: typeof parsed.reviewDate === 'string' ? parsed.reviewDate.trim() : '',
      reviewTime: typeof parsed.reviewTime === 'string' ? parsed.reviewTime.trim() : '',
      reviewText: typeof parsed.reviewText === 'string' ? parsed.reviewText.trim() : '',
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Terjadi kesalahan saat mengekstrak screenshot',
      detail: err?.message || String(err),
    });
  }
}