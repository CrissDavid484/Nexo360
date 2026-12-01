const {
  SmtpAdapter,
  SMTP_DELIVERY_STATES,
  sendViaSmtp,
  stripHeaderNewlines,
  DEFAULT_FROM_ADDRESS,
} = require('./adapters/smtpAdapter');

const MAX_OUTBOX_ITEMS = 50;
const WEBHOOK_TIMEOUT_MS = 10000;
const SUPPORT_EMAIL = 'nexo360.soporte@gmail.com';
const outbox = [];

/**
 * Escapa caracteres especiales HTML para evitar inyección en plantillas de correo.
 */
function escapeHtml(value = '') {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Enmascara una dirección de correo para almacenamiento seguro en outbox y previews.
 */
function maskEmail(email = '') {
  const clean = String(email || '').trim().toLowerCase();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function getAppPublicUrl() {
  const raw = process.env.APP_PUBLIC_URL || process.env.FRONTEND_URL || 'http://localhost:5173';
  let clean = String(raw).trim();
  while (clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  if (process.env.NODE_ENV === 'production' && !clean.startsWith('https://')) {
    clean = clean.replace(/^http:\/\//i, 'https://');
  }
  return clean;
}

function buildResetUrl(email, resetToken) {
  const baseUrl = getAppPublicUrl();
  const params = new URLSearchParams({
    mode: 'reset',
    token: String(resetToken || ''),
    email: String(email || '').trim().toLowerCase(),
  });
  return `${baseUrl}/reset-password?${params.toString()}`;
}

function maskSecretInPreview(text = '', secret = '') {
  const secrets = Array.isArray(secret) ? secret : [secret];
  let result = String(text || '');
  for (const item of secrets) {
    if (item) {
      result = result.split(String(item)).join('***');
    }
  }
  return result;
}

function recordOutboxEntry({
  to,
  subject,
  text,
  html,
  resetUrl,
  resetToken,
  deliveryMode,
  secretToMask = '',
}) {
  const isProd = process.env.NODE_ENV === 'production';
  const safeText = maskSecretInPreview(text, secretToMask).slice(0, 400);
  const safeHtml = maskSecretInPreview(html, secretToMask).slice(0, 600);

  const entry = {
    recipient: maskEmail(to),
    subject: stripHeaderNewlines(subject),
    textPreview: safeText,
    htmlPreview: safeHtml,
    ...(isProd ? {} : { resetUrl, resetToken }),
    timestamp: new Date().toISOString(),
    deliveryMode,
  };

  outbox.unshift(entry);
  if (outbox.length > MAX_OUTBOX_ITEMS) {
    outbox.pop();
  }
  return entry;
}

function buildSmtpConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '');
  const from = stripHeaderNewlines(
    process.env.MAIL_FROM || process.env.SMTP_FROM || DEFAULT_FROM_ADDRESS
  );
  return { host, port, secure, user, pass, from };
}

function renderInstitutionalEmailHtml({
  title,
  greeting,
  paragraphs = [],
  ctaLabel = '',
  ctaUrl = '',
  codeLabel = '',
  codeValue = '',
  footerNote = '',
}) {
  const safeTitle = escapeHtml(title);
  const safeGreeting = escapeHtml(greeting);
  const validCtaUrl = /^https?:\/\//i.test(String(ctaUrl || '').trim())
    ? String(ctaUrl).trim()
    : '';
  const safeCtaUrl = escapeHtml(validCtaUrl);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeCodeLabel = escapeHtml(codeLabel);
  const safeCodeValue = escapeHtml(codeValue);
  const safeFooter = escapeHtml(footerNote);

  const paragraphsHtml = paragraphs
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin: 0 0 14px 0; color: #1e293b; font-size: 15px; line-height: 1.6;">${escapeHtml(p)}</p>`
    )
    .join('\n          ');

  const ctaHtml =
    validCtaUrl && safeCtaLabel
      ? `
          <div style="margin: 22px 0;">
            <a href="${safeCtaUrl}" style="display: inline-block; background-color: #002B49; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 8px;">${safeCtaLabel}</a>
          </div>
          <p style="margin: 0 0 16px 0; font-size: 12px; color: #64748b; line-height: 1.5; word-break: break-all;">Si el botón no abre, copia este enlace en tu navegador:<br /><a href="${safeCtaUrl}" style="color: #0055a5;">${safeCtaUrl}</a></p>`
      : '';

  const codeHtml = safeCodeValue
    ? `
          <div style="margin: 18px 0; padding: 14px 16px; background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px;">
            <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 600; color: #475569; text-transform: uppercase; letter-spacing: 0.04em;">${safeCodeLabel || 'Código de recuperación'}</p>
            <p style="margin: 0; font-family: Consolas, Monaco, monospace; font-size: 14px; font-weight: 700; color: #002B49; word-break: break-all;">${safeCodeValue}</p>
          </div>`
    : '';

  return `
<!DOCTYPE html>
<html lang="es">
  <body style="margin: 0; padding: 24px 12px; background-color: #EEF2F6; font-family: Arial, Helvetica, sans-serif; color: #1e293b;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden;">
      <tr>
        <td style="background-color: #002B49; padding: 20px 28px; border-bottom: 4px solid #FFB81C;">
          <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; color: #FFB81C; letter-spacing: 0.04em;">NEXO360, DUOC UC SEDE ALAMEDA</p>
          <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff; line-height: 1.3;">${safeTitle}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding: 26px 28px;">
          <p style="margin: 0 0 14px 0; color: #0f172a; font-size: 15px; font-weight: 700;">${safeGreeting}</p>
          ${paragraphsHtml}${ctaHtml}${codeHtml}
        </td>
      </tr>
      <tr>
        <td style="padding: 16px 28px; background-color: #f8fafc; border-top: 1px solid #e2e8f0;">
          <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">${safeFooter}</p>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();
}

async function sendViaWebhook(webhookUrl, mail) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mail),
    signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error('Webhook delivery rejected');
  }
}

async function tryExternalDelivery(smtpConfig, webhookUrl, mail) {
  if (process.env.NODE_ENV === 'test' && process.env.ENABLE_SMTP_IN_TESTS !== 'true') {
    return 'fallback';
  }

  if (smtpConfig.host) {
    if (smtpConfig.user && !smtpConfig.pass) {
      console.error('[EmailService] SMTP_USER configurado sin SMTP_PASS; usando respaldo local hasta configurar la clave.');
      return 'fallback';
    }

    if (smtpConfig.user) {
      const adapter = new SmtpAdapter({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.secure,
        user: smtpConfig.user,
        pass: smtpConfig.pass,
        from: smtpConfig.from,
      });
      const res = await adapter.sendEmail({
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      });
      if (res.deliveryState === SMTP_DELIVERY_STATES.ENVIADO_SMTP) {
        console.log(`[EmailService] Correo enviado vía SMTP a ${maskEmail(mail.to)} (${smtpConfig.host}:${smtpConfig.port}).`);
        return 'smtp';
      }
      console.error(`[EmailService] Entrega SMTP fallida a ${maskEmail(mail.to)} (${res.error || 'error desconocido'}); aplicando respaldo local.`);
      return 'fallback';
    }

    try {
      await sendViaSmtp(smtpConfig, mail);
      console.log(`[EmailService] Correo enviado vía SMTP a ${maskEmail(mail.to)} (${smtpConfig.host}:${smtpConfig.port}).`);
      return 'smtp';
    } catch (err) {
      console.error(`[EmailService] Entrega SMTP fallida a ${maskEmail(mail.to)} (${err?.message || 'error desconocido'}); aplicando respaldo local.`);
      return 'fallback';
    }
  }

  if (webhookUrl) {
    try {
      await sendViaWebhook(webhookUrl, { from: smtpConfig.from, ...mail });
      console.log(`[EmailService] Correo enviado vía webhook a ${maskEmail(mail.to)}.`);
      return 'smtp';
    } catch (err) {
      console.error(`[EmailService] Webhook de correo no disponible para ${maskEmail(mail.to)} (${err?.message || 'error desconocido'}); aplicando respaldo local.`);
      return 'fallback';
    }
  }

  return 'fallback';
}

async function dispatchEmail({ to, subject, text, html, resetToken, resetUrl, secretToMask = '' }) {
  const cleanTo = stripHeaderNewlines(to).toLowerCase();
  if (!cleanTo) {
    return { delivered: false, deliveryMode: 'fallback', devPreview: null };
  }

  const smtpConfig = buildSmtpConfig();
  const webhookUrl = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
  const deliveryMode = await tryExternalDelivery(smtpConfig, webhookUrl, {
    to: cleanTo,
    subject,
    text,
    html,
  });

  const entry = recordOutboxEntry({
    to: cleanTo,
    subject,
    text,
    html,
    resetUrl,
    resetToken,
    deliveryMode,
    secretToMask,
  });

  const isProd = process.env.NODE_ENV === 'production';
  const delivered = deliveryMode === 'smtp' || (!isProd && deliveryMode === 'fallback');
  return {
    delivered,
    deliveryMode: deliveryMode === 'fallback' && isProd ? 'unconfigured_smtp' : deliveryMode,
    devPreview:
      !isProd && deliveryMode === 'fallback'
        ? {
            recipient: entry.recipient,
            subject: entry.subject,
            token: resetToken,
            resetUrl,
          }
        : null,
  };
}

/**
 * Envía el correo de bienvenida institucional: invitación a activar cuenta o confirmación tras activarla.
 */
async function sendWelcomeEmail({
  to,
  fullName,
  activationUrl,
  activationToken,
  resetToken,
  roleLabel,
  initialPassword,
  activated = false,
}) {
  const cleanTo = stripHeaderNewlines(to).toLowerCase();
  const displayName = String(fullName || 'Usuario Duoc UC').trim();
  const displayRole = String(roleLabel || 'Miembro Institucional').trim();
  const targetUrl = activationUrl || (resetToken ? buildResetUrl(cleanTo, resetToken) : '');
  const isActivatedConfirmation = activated || !targetUrl;

  if (isActivatedConfirmation) {
    const loginUrl = `${getAppPublicUrl()}/login`;
    const includeInitialPassword = !activated && Boolean(initialPassword);
    const subject = 'Bienvenido/a a Nexo360: tu cuenta ya está activa';
    const title = 'Tu cuenta ya está activa';
    const paragraphs = [
      `Tu cuenta en Nexo360 (Duoc UC, Sede Alameda) ya quedó activa con el perfil ${displayRole} para el correo ${cleanTo}.`,
      includeInitialPassword
        ? 'Ya puedes entrar a la plataforma con tu contraseña inicial temporal y actualizarla por una contraseña personal al iniciar sesión.'
        : 'Ya puedes entrar a la plataforma con la contraseña que definiste para acceder a tus servicios y módulos asignados.',
      `Si tú no activaste esta cuenta, avísanos de inmediato escribiendo a ${SUPPORT_EMAIL}.`,
    ];
    const footerNote = 'Este correo se envió automáticamente desde Nexo360, Duoc UC Sede Alameda.';

    const text = [
      title,
      '',
      `Hola ${displayName},`,
      '',
      ...paragraphs,
      ...(includeInitialPassword ? ['', `Contraseña inicial temporal: ${initialPassword}`] : []),
      '',
      `Entrar a Nexo360: ${loginUrl}`,
      '',
      footerNote,
    ].join('\n');

    const html = renderInstitutionalEmailHtml({
      title,
      greeting: `Hola ${displayName},`,
      paragraphs,
      ctaLabel: 'Entrar a Nexo360',
      ctaUrl: loginUrl,
      codeLabel: includeInitialPassword ? 'Contraseña inicial temporal' : '',
      codeValue: includeInitialPassword ? initialPassword : '',
      footerNote,
    });

    return dispatchEmail({
      to: cleanTo,
      subject,
      text,
      html,
      resetToken: undefined,
      resetUrl: loginUrl,
      secretToMask: initialPassword || '',
    });
  }

  const subject = 'Bienvenido/a a Nexo360: activa tu cuenta';
  const title = 'Activa tu cuenta en Nexo360';
  const paragraphs = [
    `Creamos tu cuenta en Nexo360 (Duoc UC, Sede Alameda) con el perfil ${displayRole}. Tu correo de acceso es ${cleanTo}.`,
    initialPassword
      ? 'Ya puedes iniciar sesión con tu contraseña inicial temporal y cambiarla al entrar, o definir tu contraseña personal desde el enlace de activación (vigente por 48 horas).'
      : 'Antes de iniciar sesión, debes activar tu cuenta y crear tu contraseña personal. El enlace de activación dura 48 horas.',
    `Si el enlace venció o tienes algún problema para entrar, escríbenos a ${SUPPORT_EMAIL}.`,
  ];
  const footerNote =
    'Este correo se envió automáticamente desde Nexo360, Duoc UC Sede Alameda. Tus datos personales se resguardan bajo la Ley N° 21.719 de Protección de Datos Personales.';

  const text = [
    title,
    '',
    `Hola ${displayName},`,
    '',
    ...paragraphs,
    ...(initialPassword ? ['', `Contraseña inicial temporal: ${initialPassword}`] : []),
    '',
    `Activar cuenta y crear contraseña: ${targetUrl}`,
    '',
    footerNote,
  ].join('\n');

  const html = renderInstitutionalEmailHtml({
    title,
    greeting: `Hola ${displayName},`,
    paragraphs,
    ctaLabel: 'Activar cuenta y crear contraseña',
    ctaUrl: targetUrl,
    codeLabel: initialPassword ? 'Contraseña inicial temporal' : '',
    codeValue: initialPassword || '',
    footerNote,
  });

  const tokenSecret = activationToken || resetToken || '';
  return dispatchEmail({
    to: cleanTo,
    subject,
    text,
    html,
    resetToken: activationToken || resetToken,
    resetUrl: targetUrl,
    secretToMask: [tokenSecret, initialPassword].filter(Boolean),
  });
}

/**
 * Envía un correo de recuperación de contraseña con token criptográfico de un solo uso.
 */
async function sendPasswordResetEmail({ to, fullName, resetToken }) {
  const cleanTo = stripHeaderNewlines(to).toLowerCase();
  const displayName = String(fullName || 'Usuario Duoc UC').trim();
  const resetUrl = buildResetUrl(cleanTo, resetToken);
  const subject = 'Recupera tu contraseña en Nexo360';
  const title = 'Recupera tu contraseña en Nexo360';
  const paragraphs = [
    `Recibimos una solicitud para cambiar la contraseña de tu cuenta (${cleanTo}) en Nexo360.`,
    'El siguiente enlace y el código de un solo uso vencen en 30 minutos.',
    `Si no pediste este cambio, ignora este mensaje. Tu contraseña actual seguirá funcionando y, si tienes dudas, puedes escribir a ${SUPPORT_EMAIL}.`,
  ];
  const footerNote = 'Este correo se envió automáticamente desde Nexo360, Duoc UC Sede Alameda.';

  const text = [
    title,
    '',
    `Hola ${displayName},`,
    '',
    ...paragraphs,
    '',
    `Restablecer contraseña: ${resetUrl}`,
    `Código de recuperación: ${resetToken}`,
    '',
    footerNote,
  ].join('\n');

  const html = renderInstitutionalEmailHtml({
    title,
    greeting: `Hola ${displayName},`,
    paragraphs,
    ctaLabel: 'Restablecer contraseña',
    ctaUrl: resetUrl,
    codeLabel: 'Código de recuperación',
    codeValue: resetToken,
    footerNote,
  });

  return dispatchEmail({
    to: cleanTo,
    subject,
    text,
    html,
    resetToken,
    resetUrl,
    secretToMask: resetToken || '',
  });
}

function getOutbox() {
  return outbox.map((entry) => ({ ...entry }));
}

function clearOutbox() {
  outbox.length = 0;
}

module.exports = {
  sendWelcomeEmail,
  sendPasswordResetEmail,
  getOutbox,
  clearOutbox,
  sendViaSmtp,
  buildSmtpConfig,
  getAppPublicUrl,
  buildResetUrl,
};
