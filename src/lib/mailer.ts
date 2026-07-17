import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
    if (!process.env.SMTP_HOST) return null;
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: Number(process.env.SMTP_PORT) === 465,
            auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        });
    }
    return transporter;
}

export async function sendMail(to: string, subject: string, html: string) {
    const t = getTransporter();

    if (!t) {
        // No SMTP configured (local dev default) - log the email instead of sending it.
        console.log(
            `\n--- Dev email (SMTP not configured, see .env.local) ---\nTo: ${to}\nSubject: ${subject}\n\n${html}\n---------------------------------------------------------\n`
        );
        return;
    }

    await t.sendMail({
        from: process.env.SMTP_FROM || "ODM Projects <no-reply@example.com>",
        to,
        subject,
        html,
    });
}

export function verificationEmailHtml(link: string) {
    return `<p>Welcome to ODM Projects.</p><p>Click the link below to verify your email address and activate your account:</p><p><a href="${link}">${link}</a></p><p>This link expires in 24 hours.</p>`;
}
