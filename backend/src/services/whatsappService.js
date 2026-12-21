const normalizeWhatsAppNumber = (phone) => {
  if (typeof phone !== 'string') {
    throw new TypeError('Nomor WhatsApp harus berupa teks.');
  }

  const digits = phone.replace(/\D/g, '');
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
      ? `62${digits}`
      : digits;

  if (!/^\d{8,15}$/.test(normalized)) {
    throw new Error('Nomor WhatsApp tidak valid.');
  }

  return normalized;
};

const sendWhatsAppMessage = async (target, message) => {
  const token = process.env.FONNTE_TOKEN;
  if (!token) throw new Error('FONNTE_TOKEN belum dikonfigurasi.');
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('Pesan WhatsApp tidak boleh kosong.');
  }

  const formData = new FormData();
  formData.append('target', normalizeWhatsAppNumber(target));
  formData.append('message', message);

  const response = await fetch('https://api.fonnte.com/send', {
    method: 'POST',
    headers: { Authorization: token },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Fonnte gagal mengirim pesan (HTTP ${response.status}).`);
  }

  const result = await response.json();
  if (!result.status) {
    throw new Error('Fonnte menolak pengiriman pesan.');
  }

  return result;
};

module.exports = { normalizeWhatsAppNumber, sendWhatsAppMessage };
