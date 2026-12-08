import {
  createAdminToken,
  getAdminPin,
  jsonResponse,
  timingSafeEqualStr,
  verifyAdminToken,
} from './_shared';

export default async (req: Request): Promise<Response> => {
  if (req.method === 'GET') {
    const valid = verifyAdminToken(req.headers.get('authorization'));
    return jsonResponse({ authenticated: valid });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Phương thức không được hỗ trợ' }, 405);
  }

  try {
    const body = (await req.json()) as { pin?: string };
    const pin = String(body?.pin || '').trim();
    if (!pin) {
      return jsonResponse({ error: 'Vui lòng nhập mã PIN' }, 400);
    }

    const expectedPin = getAdminPin();
    if (!timingSafeEqualStr(pin, expectedPin)) {
      return jsonResponse({ error: 'Mã PIN không chính xác' }, 401);
    }

    const token = createAdminToken();
    return jsonResponse({ ok: true, token });
  } catch {
    return jsonResponse({ error: 'Dữ liệu gửi lên không hợp lệ' }, 400);
  }
};
