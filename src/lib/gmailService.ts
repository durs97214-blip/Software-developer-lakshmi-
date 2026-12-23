import { clearGmailConnection, getGmailConnection } from './firebase';

function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeHeader(value: string): string {
  const safe = stripHeaderNewlines(value);
  if (/^[\x20-\x7E]*$/.test(safe)) return safe;
  const bytes = new TextEncoder().encode(safe);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface GmailSendResult {
  ok: boolean;
  provider: 'Gmail';
  messageId?: string;
  needsReauth?: boolean;
  error?: string;
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  text: string;
  fromEmail?: string;
}): Promise<GmailSendResult> {
  const { accessToken, email } = getGmailConnection();
  if (!accessToken) {
    return {
      ok: false,
      provider: 'Gmail',
      needsReauth: true,
      error: 'Gmail is not connected in this session. Click "Sign in with Google (Gmail)" to connect.',
    };
  }

  const safeTo = stripHeaderNewlines(params.to);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeTo)) {
    return {
      ok: false,
      provider: 'Gmail',
      error: 'Invalid recipient email address.',
    };
  }

  const fromHeader = params.fromEmail || email || '';
  const headers = [
    ...(fromHeader ? [`From: ${stripHeaderNewlines(fromHeader)}`] : []),
    `To: ${safeTo}`,
    `Subject: ${encodeMimeHeader(params.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];

  const rfc2822 = `${headers.join('\r\n')}\r\n\r\n${params.text}`;
  const raw = toBase64Url(rfc2822);

  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });

    if (res.status === 401 || res.status === 403) {
      clearGmailConnection();
      return {
        ok: false,
        provider: 'Gmail',
        needsReauth: true,
        error: 'Gmail permission expired or was revoked. Please click "Sign in with Google (Gmail)" again.',
      };
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiMsg =
        typeof data?.error?.message === 'string'
          ? data.error.message
          : `Gmail send failed (HTTP ${res.status}).`;
      return {
        ok: false,
        provider: 'Gmail',
        error: apiMsg,
      };
    }

    return {
      ok: true,
      provider: 'Gmail',
      messageId: typeof data?.id === 'string' ? data.id : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'Gmail',
      error: err instanceof Error ? err.message : 'Network error calling Gmail API.',
    };
  }
}
