/** Padanan pesan aplikasi untuk mode EN frontend. Tidak menyertakan body request atau rincian internal database. */
const messages = {
  'Lampiran materi hanya dapat dikelola admin.':
    'Only administrators can manage learning attachments.',
  'Materi sekolah tidak ditemukan.': 'School learning materials were not found.',
  'Silakan masuk kembali.': 'Please sign in again.',
  'Fitur ini hanya untuk guru BK.': 'This feature is for counselors only.',
  'Fitur ini hanya untuk siswa.': 'This feature is for students only.',
  'Fitur ini hanya untuk admin.': 'This feature is for administrators only.',
  'Asal permintaan tidak diizinkan. Periksa APP_ORIGIN.':
    'This website origin is not allowed. Check the frontend address.',
  'Akun belum terhubung ke sekolah.': 'This account has not been assigned to a school.',
  'Data sudah berubah. Perbarui data sebelum mengedit kembali.':
    'The data has changed. Refresh it before editing again.',
  'Zona waktu sekolah belum didukung.': 'The school timezone is not supported.',
  'Rentang tanggal tidak valid atau lebih dari 366 hari.':
    'Choose a valid date range of at most 366 days.',
  'Sekolah tidak ditemukan.': 'School not found.',
  'Pengguna tidak ditemukan.': 'User not found.',
  'Admin tidak boleh menonaktifkan atau menurunkan perannya sendiri.':
    'Administrators cannot deactivate or demote their own account.',
  'Minimal satu admin aktif harus dipertahankan.': 'At least one active administrator must remain.',
  'Pilih sekolah pengguna.': 'Choose a school for this user.',
  'Sekolah tidak tersedia atau nonaktif.': 'This school is unavailable or inactive.',
  'Kelas belum tersedia. Guru sekolah harus menambahkan kelas terlebih dahulu.':
    'This class does not exist yet. A school counselor must add it first.',
  'Akun memiliki data belajar/konsultasi. Pindah sekolah atau peran memerlukan pemindahan data khusus; buat akun terpisah.':
    'This account has study or counseling data. Changing its school or role requires a separate data migration; create a separate account.',
  'Janji tidak ditemukan.': 'Appointment not found.',
  'Janji ini sudah ditutup. Buat janji baru.':
    'This appointment is closed. Create a new appointment.',
  'Pilih peserta janji.': 'Choose the appointment participants.',
  'Peserta harus aktif dan berasal dari sekolah yang sama.':
    'Participants must be active and belong to the same school.',
  'Hanya guru terkait yang dapat mengonfirmasi atau menyelesaikan janji.':
    'Only the participating counselor can confirm or complete this appointment.',
  'Konfirmasi janji sebelum menyelesaikannya.':
    'Confirm the appointment before marking it complete.',
  'Pilih waktu janji yang akan datang.': 'Choose a future appointment time.',
  'Peserta memiliki janji lain dalam slot 30 menit ini.':
    'A participant has another appointment in this 30-minute slot.',
  'Item tidak ditemukan.': 'Item not found.',
  'Jam selesai harus setelah jam mulai.': 'The end time must be after the start time.',
  'Batas 500 item tercapai. Hapus item yang tidak diperlukan.':
    'The 500-item limit has been reached. Remove items you no longer need.',
  'Pendaftaran mandiri hanya untuk siswa. Akun guru dan admin dibuat oleh admin.':
    'Self-registration is for students only. Counselor and administrator accounts are created by an administrator.',
  'Kelas tidak tersedia atau pendaftaran ditutup.':
    'The class is unavailable or registration is closed.',
  'Email atau kata sandi salah.': 'Incorrect email, password, or account role.',
  'Email atau nama sudah terdaftar.': 'This email, name, or school code is already registered.',
  'ID pesan telah digunakan untuk payload berbeda. Buat kiriman baru.':
    'This message ID was used for different content. Check the history and create a new message.',
  'Pesan tidak tersedia atau sudah diperbarui. Muat ulang kotak masuk.':
    'This message is unavailable or has changed. Refresh the inbox.',
  'Pertanyaan tidak ditemukan.': 'Question not found.',
  'Jenis pertanyaan tidak dapat diubah. Buat pertanyaan baru.':
    'The question type cannot be changed. Create a new question.',
  'Maksimal 100 pertanyaan per jenis.': 'Each question type is limited to 100 questions.',
  'Jawab seluruh pertanyaan aktif tepat satu kali.': 'Answer every active question exactly once.',
  'Jenis jawaban tidak sesuai pertanyaan.': 'The answer type does not match the question.',
  'Isi minimal satu jawaban refleksi.': 'Enter at least one reflection answer.',
  'Izin berbagi teks hanya untuk refleksi.': 'Text sharing consent applies only to reflections.',
  'Sumber tindak lanjut tidak boleh diganti.': 'The source of a follow-up cannot be changed.',
  'Sumber tidak lagi dibagikan. Perbarui data.':
    'The source is no longer shared. Refresh the data.',
  'Database belum disiapkan. Jalankan npm run db:setup.':
    'The database has not been initialized. Contact the website administrator.',
  'Data berubah di perangkat lain. Perbarui data sebelum mengedit.':
    'The data changed on another device. Refresh it before editing.',
  'Item pemeriksaan tidak ditemukan.': 'Check item not found.',
  'Janji hanya untuk peserta siswa/guru.':
    'Appointments are available only to student and counselor participants.',
};
export function englishError(message, status) {
  if (messages[message]) return messages[message];
  if (status >= 500) return 'The service is unavailable. Please try again later.';
  return (
    {
      400: 'Check your input and try again.',
      401: 'Please sign in again.',
      403: 'Access denied.',
      404: 'This item is unavailable.',
      409: 'The data has changed. Refresh it before trying again.',
    }[status] || 'The request failed. Please try again.'
  );
}
