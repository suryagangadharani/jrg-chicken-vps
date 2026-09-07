// Transactional Email Service Abstraction for JRG Chicken

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<{ success: boolean; id?: string; error?: string }> {
  const provider = (process.env.EMAIL_PROVIDER || "resend").toLowerCase();
  const fromEmail = process.env.EMAIL_FROM || "JRG Chicken <chicken.jrg@gmail.com>";
  const apiKey = process.env.RESEND_API_KEY;

  if (provider === "resend") {
    if (!apiKey) {
      console.warn("⚠️ [Email Service] RESEND_API_KEY is not configured in environment variables.");
      console.warn(`📩 [Email Simulation] To: ${options.to} | Subject: ${options.subject}`);
      return { success: true, id: "simulated_email_id" };
    }

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [options.to],
          subject: options.subject,
          html: options.html,
          text: options.text,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        console.error("❌ Resend API Error:", data);
        return { success: false, error: data.message || "Failed to send email via Resend" };
      }

      console.log(`✅ [Email Sent] Successfully sent reset email to ${options.to} via Resend. ID: ${data.id}`);
      return { success: true, id: data.id };
    } catch (err: any) {
      console.error("❌ Email sending failed:", err?.message || err);
      return { success: false, error: err?.message || "Failed to send email" };
    }
  }

  // Console Fallback Driver
  console.log(`📩 [Email Log Driver] To: ${options.to} | Subject: ${options.subject}`);
  return { success: true, id: "log_driver_id" };
}

export async function sendPasswordResetEmail(toEmail: string, rawToken: string): Promise<boolean> {
  const baseUrl = process.env.VITE_APP_URL || process.env.APP_URL || "https://jrgchicken.in";
  const resetUrl = `${baseUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;

  console.log(`🔑 [Password Reset Link Generated] For: ${toEmail}`);
  console.log(`🔗 Link: ${resetUrl}`);

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Reset your JRG Chicken password</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f9f6f0; color: #1c1917; margin: 0; padding: 20px; }
        .container { max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; border: 1px solid #e7e5e4; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05); }
        .header { background-color: #D6001C; padding: 28px 24px; text-align: center; }
        .header h1 { color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.5px; }
        .header p { color: #fecdd3; margin: 4px 0 0 0; font-size: 13px; text-transform: uppercase; letter-spacing: 1px; }
        .body { padding: 32px 28px; }
        .body p { font-size: 15px; line-height: 1.6; color: #44403c; margin: 0 0 16px 0; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background-color: #D6001C; color: #ffffff !important; font-weight: 600; font-size: 15px; text-decoration: none; padding: 14px 32px; border-radius: 10px; box-shadow: 0 4px 12px rgba(214,0,28,0.25); }
        .note { font-size: 13px; color: #78716c; background-color: #f5f5f4; border-left: 3px solid #D6001C; padding: 12px 16px; border-radius: 6px; margin-top: 24px; }
        .footer { background-color: #fafaf9; padding: 20px; text-align: center; border-top: 1px solid #f5f5f4; font-size: 12px; color: #a8a29e; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>JRG Chicken</h1>
          <p>Exclusive Cuts</p>
        </div>
        <div class="body">
          <p>Hello,</p>
          <p>We received a request to reset your JRG Chicken account password. Click the button below to choose a new secure password:</p>
          <div class="btn-container">
            <a href="${resetUrl}" class="btn" target="_blank">Reset Password</a>
          </div>
          <p>Or copy and paste this link into your browser:</p>
          <p style="font-size: 12px; word-break: break-all; color: #D6001C;">${resetUrl}</p>
          <div class="note">
            ⏱️ <strong>Security Note:</strong> This reset link expires in <strong>60 minutes</strong> and can only be used once.<br/><br/>
            If you did not request a password reset, you can safely ignore this email — your password will remain unchanged.
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} JRG Chicken, Jangareddygudem, Andhra Pradesh. All rights reserved.<br/>
          Contact: chicken.jrg@gmail.com | 7659018774
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `Hello,\n\nWe received a request to reset your JRG Chicken password.\n\nPlease visit the following link to reset your password:\n${resetUrl}\n\nThis link will expire in 60 minutes.\n\nIf you did not request this password reset, please ignore this email.`;

  const result = await sendEmail({
    to: toEmail,
    subject: "Reset your JRG Chicken password",
    html,
    text,
  });

  return result.success;
}
