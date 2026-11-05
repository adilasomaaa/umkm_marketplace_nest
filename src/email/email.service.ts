import { MailerService } from '@nestjs-modules/mailer';
import { Injectable } from '@nestjs/common';

export type PenerimaToko = {
  email: string;
  nama_pemilik: string;
  nama_toko: string;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const layout = (accent: string, title: string, body: string) => `
  <div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#18181b">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
      <div style="background:${accent};padding:24px 28px;color:#ffffff">
        <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;opacity:.85">UMKM KTG</p>
        <h1 style="margin:8px 0 0;font-size:22px">${title}</h1>
      </div>
      <div style="padding:28px;font-size:15px;line-height:1.6">${body}
        <p style="margin:28px 0 0">Salam hangat,<br/><strong>Tim UMKM KTG</strong></p>
      </div>
    </div>
  </div>`;

@Injectable()
export class EmailService {
  constructor(private mailerService: MailerService) {}

  async sendAcceptNotification(
    penerima: PenerimaToko,
    username: string,
    password: string,
  ) {
    const nama = escapeHtml(penerima.nama_pemilik);
    const toko = escapeHtml(penerima.nama_toko);
    await this.mailerService.sendMail({
      to: penerima.email,
      subject: `Selamat! Toko ${penerima.nama_toko} telah disetujui`,
      html: layout(
        '#15803d',
        'Pendaftaran toko disetujui',
        `
        <p>Halo <strong>${nama}</strong>,</p>
        <p>Toko <strong>${toko}</strong> telah diverifikasi dan sekarang aktif di platform kami.</p>
        <p>Gunakan data berikut untuk masuk:</p>
        <table style="width:100%;border-collapse:collapse;background:#f4f4f5;border-radius:8px">
          <tr><td style="padding:12px 16px;color:#71717a;width:110px">Email</td>
              <td style="padding:12px 16px;font-weight:bold">${escapeHtml(username)}</td></tr>
          <tr><td style="padding:12px 16px;color:#71717a">Password</td>
              <td style="padding:12px 16px;font-weight:bold;font-family:monospace;font-size:16px">${escapeHtml(password)}</td></tr>
        </table>
        <p style="font-size:13px;color:#71717a">Password awal adalah NIB diikuti tanggal pendaftaran (DDMMYYYY). Segera ganti password setelah masuk.</p>`,
      ),
    });
  }

  async sendRejectNotification(penerima: PenerimaToko, catatan: string) {
    const nama = escapeHtml(penerima.nama_pemilik);
    const toko = escapeHtml(penerima.nama_toko);
    await this.mailerService.sendMail({
      to: penerima.email,
      subject: `Pemberitahuan verifikasi toko ${penerima.nama_toko}`,
      html: layout(
        '#b91c1c',
        'Pendaftaran toko belum dapat disetujui',
        `
        <p>Halo <strong>${nama}</strong>,</p>
        <p>Terima kasih telah mendaftarkan toko <strong>${toko}</strong>. Setelah kami periksa, pendaftaran ini belum dapat kami setujui.</p>
        <p style="margin-bottom:6px;color:#71717a;font-size:13px;text-transform:uppercase;letter-spacing:1px">Catatan dari tim verifikasi</p>
        <div style="border-left:4px solid #b91c1c;background:#fef2f2;padding:14px 16px;border-radius:4px;white-space:pre-line">${escapeHtml(catatan)}</div>
        <p>Silakan perbaiki data sesuai catatan di atas, lalu daftar kembali menggunakan email yang sama.</p>`,
      ),
    });
  }
}
