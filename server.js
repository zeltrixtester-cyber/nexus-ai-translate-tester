import express from 'express'
import dotenv from 'dotenv'
import nodemailer from 'nodemailer'

dotenv.config()

const app = express()
const port = Number(process.env.API_PORT || 8787)
const otpStore = new Map()

app.use(express.json())

const transporter =
  process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE || 'false') === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      })
    : null

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, smtpConfigured: Boolean(transporter) })
})

app.post('/api/send-otp', async (req, res) => {
  const { email } = req.body ?? {}
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ ok: false, message: 'Valid email is required.' })
  }
  if (!transporter) {
    return res
      .status(503)
      .json({ ok: false, message: 'SMTP is not configured. Add .env settings.' })
  }

  const normalizedEmail = email.trim().toLowerCase()
  const code = String(Math.floor(100000 + Math.random() * 900000))
  otpStore.set(normalizedEmail, {
    code,
    expiresAt: Date.now() + 5 * 60 * 1000,
  })

  const fromName = process.env.MAIL_FROM_NAME || 'Nexus AI Meet'
  const fromEmail = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER
  const from = `"${fromName}" <${fromEmail}>`

  try {
    await transporter.sendMail({
      from,
      to: normalizedEmail,
      subject: 'Your Nexus AI Meet verification code',
      text: `Your verification code is ${code}. This code expires in 5 minutes.`,
      html: `<p>Your verification code is <strong>${code}</strong>.</p><p>This code expires in 5 minutes.</p>`,
    })
    return res.json({ ok: true })
  } catch (error) {
    console.error('sendMail failed:', error)
    return res.status(500).json({ ok: false, message: 'Failed to send email.' })
  }
})

app.post('/api/verify-otp', (req, res) => {
  const { email, code } = req.body ?? {}
  if (!email || !code || typeof email !== 'string' || typeof code !== 'string') {
    return res.status(400).json({ ok: false, message: 'Email and code are required.' })
  }

  const normalizedEmail = email.trim().toLowerCase()
  const record = otpStore.get(normalizedEmail)
  if (!record) {
    return res.status(400).json({ ok: false, message: 'No OTP found for this email.' })
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(normalizedEmail)
    return res.status(400).json({ ok: false, message: 'OTP expired.' })
  }
  if (record.code !== code.trim()) {
    return res.status(400).json({ ok: false, message: 'Invalid OTP.' })
  }

  otpStore.delete(normalizedEmail)
  return res.json({ ok: true })
})

app.listen(port, () => {
  console.log(`Nexus API running on http://localhost:${port}`)
})
