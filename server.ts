import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { Resend } from 'resend';
import dotenv from 'dotenv';
import Stripe from 'stripe';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // Global error handler to ensure JSON responses
  app.use((err: any, req: any, res: any, next: any) => {
    console.error('[Global Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ 
        error: { 
          message: 'Internal Server Error', 
          details: err.message,
          stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
        } 
      });
    }
  });

  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      env: process.env.NODE_ENV,
      hasResendKey: !!process.env.RESEND_API_KEY,
      verifiedSender: process.env.RESEND_VERIFIED_SENDER || 'onboarding@resend.dev'
    });
  });

  app.post("/api/send-invoice", async (req, res) => {
    try {
      const { to, customerName, invoiceNumber, pdfBase64, fromEmail, fromName, businessContact, scheduleData } = req.body;

      if (!to) {
        return res.status(400).json({ error: { message: 'Recipient email (to) is required' } });
      }

      const apiKey = process.env.RESEND_API_KEY;
      const verifiedSender = process.env.RESEND_VERIFIED_SENDER || 'onboarding@resend.dev';

      if (!apiKey) {
        console.warn('RESEND_API_KEY is not set. Skipping email sending.');
        return res.json({ success: true, message: 'Email sending skipped (no API key)' });
      }

      console.log(`[Email] Attempting to send ${invoiceNumber} to ${to}`);
      
      let resendInstance;
      try {
        resendInstance = new Resend(apiKey);
      } catch (initErr) {
        console.error('[Email] Failed to initialize Resend:', initErr);
        return res.status(500).json({ error: { message: 'Failed to initialize email service', details: (initErr as Error).message } });
      }

      const attachments = pdfBase64 && pdfBase64.length > 30 ? [
        {
          filename: `Invoice_${invoiceNumber}.pdf`,
          content: pdfBase64.split(',')[1], // Remove data:application/pdf;base64,
        },
      ] : [];

      let subject = '';
      let html = '';

      if (invoiceNumber === 'TEST') {
        subject = 'Test Email from HomeServicesIT';
        html = `
          <div style="font-family: sans-serif; padding: 20px; color: #333;">
            <h2 style="color: #0F0E47;">Test Successful!</h2>
            <p>This is a test email to verify your Resend integration is working correctly.</p>
            <p>Sent at: ${new Date().toLocaleString()}</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="font-size: 12px; color: #666;">HomeServicesIT System</p>
          </div>
        `;
      } else if (invoiceNumber === 'SCHEDULE') {
        subject = `Upcoming Schedule: ${scheduleData?.period || 'Next 7 Days'}`;
        const jobsHtml = scheduleData?.jobs?.map((job: any) => `
          <div style="margin-bottom: 15px; padding: 10px; border-left: 4px solid #0F0E47; background: #f9f9f9;">
            <p style="margin: 0; font-weight: bold;">${job.date} - ${job.customerName}</p>
            <p style="margin: 2px 0; font-size: 14px; color: #666;">${job.address}</p>
            ${job.time ? `<p style="margin: 2px 0; font-size: 12px;">Time: ${job.time}</p>` : ''}
          </div>
        `).join('') || '<p>No jobs scheduled for this period.</p>';

        html = `
          <div style="font-family: sans-serif; padding: 20px; color: #333;">
            <h2 style="color: #0F0E47;">Upcoming Schedule</h2>
            <p>Here is your schedule for ${scheduleData?.period || 'the upcoming period'}:</p>
            <div style="margin: 20px 0;">
              ${jobsHtml}
            </div>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="font-size: 12px; color: #666;">HomeServicesIT Business Owner Report</p>
          </div>
        `;
      } else {
        subject = invoiceNumber === 'REMINDER' 
          ? `Reminder: Upcoming Service from ${fromName || 'HomeServicesIT'}`
          : invoiceNumber === 'CREW_SCHEDULE'
          ? `Daily Schedule for ${customerName} - ${fromName || 'HomeServicesIT'}`
          : `Invoice #${invoiceNumber} from ${fromName || 'HomeServicesIT'}`;
        
        html = `
          <div style="font-family: sans-serif; padding: 20px; color: #333;">
            <h2 style="color: #0F0E47;">Hello ${customerName},</h2>
            <p>${invoiceNumber === 'REMINDER' 
              ? `This is a friendly reminder that you have a service scheduled for tomorrow.`
              : invoiceNumber === 'CREW_SCHEDULE'
              ? `Please find your schedule for today below. You can also access it via your crew portal.`
              : `Please find your invoice #${invoiceNumber} attached to this email.`
            }</p>

            <p>Thank you for your business!</p>
            
            <div style="margin-top: 30px; padding: 15px; background-color: #f9f9f9; border-radius: 8px; border: 1px solid #eee;">
              <p style="font-weight: bold; margin-bottom: 10px;">Do not reply to this email.</p>
              <p style="margin-bottom: 5px;">If you have any questions, please reach out to:</p>
              <p style="margin: 2px 0;"><strong>${businessContact?.name || fromName || 'HomeServicesIT'}</strong></p>
              ${businessContact?.address ? `<p style="margin: 2px 0;">${businessContact.address}</p>` : ''}
              ${businessContact?.phone ? `<p style="margin: 2px 0;">Phone: ${businessContact.phone}</p>` : ''}
              ${businessContact?.email ? `<p style="margin: 2px 0;">Email: ${businessContact.email}</p>` : ''}
            </div>

            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="font-size: 12px; color: #666;">${fromName || 'HomeServicesIT Service'}</p>
          </div>
        `;
      }

      console.log(`[Email] Sending via Resend: from=${verifiedSender}, to=${to}`);
      const { data, error } = await resendInstance.emails.send({
        from: `${fromName || 'HomeServicesIT'} <${verifiedSender}>`,
        to: [to],
        subject,
        html,
        attachments,
      });

      if (error) {
        console.error('[Email] Resend error:', error);
        return res.status(400).json({ error });
      }

      console.log(`[Email] Success: ${data?.id}`);
      res.status(200).json({ data });
    } catch (err) {
      console.error('[Email] CRITICAL ERROR:', err);
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/create-payment-intent", async (req, res) => {
    const { amount, currency, stripeSecretKey, metadata } = req.body;

    const secretKey = stripeSecretKey || process.env.STRIPE_SECRET_KEY;

    if (!secretKey) {
      console.warn('Stripe Secret Key is not set. Skipping payment intent creation.');
      return res.json({ success: true, clientSecret: 'mock_secret', message: 'Payment intent skipped (no API key)' });
    }

    try {
      const stripe = new Stripe(secretKey, {
        apiVersion: '2023-10-16' as any,
      });

      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amount * 100), // Stripe expects cents
        currency: currency || 'usd',
        metadata,
        automatic_payment_methods: {
          enabled: true,
        },
      });

      res.status(200).json({
        clientSecret: paymentIntent.client_secret,
      });
    } catch (err: any) {
      console.error('Stripe error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/create-checkout-session", async (req, res) => {
    const { userId, userEmail } = req.body;
    
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const priceId = process.env.STRIPE_PRICE_ID || process.env.STRIPE_PRICE_ID_MONTHLY;

    const origin = req.get('origin') || req.headers.origin || 'http://localhost:3000';

    if (!secretKey || !priceId) {
      console.warn('Stripe Secret Key or Price ID is not set. Skipping checkout session creation.');
      return res.json({ success: true, url: `${origin}/settings?mock_success=true`, message: 'Checkout session skipped (no API key)' });
    }

    try {
      const stripe = new Stripe(secretKey, {
        apiVersion: '2023-10-16' as any,
      });

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price: priceId,
            quantity: 1,
          },
        ],
        mode: 'subscription',
        success_url: `${origin}/settings?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/subscription`,
        customer_email: userEmail,
        metadata: {
          userId,
        },
      });

      res.json({ url: session.url });
    } catch (err: any) {
      console.error('Stripe error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
