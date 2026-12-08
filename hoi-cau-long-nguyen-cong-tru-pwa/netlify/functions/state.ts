import type { ClubDatabase } from '../../src/types';
import {
  jsonResponse,
  readDatabaseStrong,
  toPublicDatabase,
  verifyAdminToken,
  writeDatabaseConditional,
} from './_shared';

export default async (req: Request): Promise<Response> => {
  const isAdmin = verifyAdminToken(req.headers.get('authorization'));

  if (req.method === 'GET') {
    try {
      const url = new URL(req.url);
      const clientVersionParam = url.searchParams.get('version');
      const clientRoleParam = url.searchParams.get('role');
      const currentRole = isAdmin ? 'admin' : 'viewer';

      const { data, etag } = await readDatabaseStrong();

      if (
        clientVersionParam &&
        Number(clientVersionParam) === data.version &&
        clientRoleParam === currentRole
      ) {
        return jsonResponse({
          unchanged: true,
          role: currentRole,
          version: data.version,
          etag,
        });
      }

      return jsonResponse({
        unchanged: false,
        role: currentRole,
        etag,
        data: isAdmin ? data : toPublicDatabase(data),
      });
    } catch (err) {
      console.error('Error reading state:', err);
      return jsonResponse({ error: 'Không thể tải dữ liệu từ máy chủ' }, 500);
    }
  }

  if (req.method === 'PUT') {
    if (!isAdmin) {
      return jsonResponse(
        { error: 'Bạn cần đăng nhập Ban tổ chức để thực hiện thay đổi' },
        401
      );
    }

    try {
      const body = (await req.json()) as {
        data?: ClubDatabase;
        expectedVersion?: number;
        expectedEtag?: string;
      };

      if (!body?.data || typeof body.expectedVersion !== 'number') {
        return jsonResponse({ error: 'Thiếu dữ liệu hoặc phiên bản gốc' }, 400);
      }

      const { data: current, etag: currentEtag } = await readDatabaseStrong();

      if (
        current.version !== body.expectedVersion ||
        (body.expectedEtag && currentEtag && body.expectedEtag !== currentEtag)
      ) {
        return jsonResponse(
          {
            error: 'Dữ liệu đã được cập nhật bởi thiết bị khác. Vui lòng xử lý xung đột.',
            conflict: true,
            serverEtag: currentEtag,
            serverState: current,
          },
          409
        );
      }

      const now = new Date().toISOString();
      const nextData: ClubDatabase = {
        ...body.data,
        version: current.version + 1,
        updatedAt: now,
      };

      const writeRes = await writeDatabaseConditional(nextData, currentEtag);
      if (!writeRes.modified) {
        const latest = await readDatabaseStrong();
        return jsonResponse(
          {
            error: 'Xung đột ghi đồng thời. Vui lòng thử lại.',
            conflict: true,
            serverEtag: latest.etag,
            serverState: latest.data,
          },
          409
        );
      }

      return jsonResponse({
        ok: true,
        etag: writeRes.etag || '',
        data: nextData,
      });
    } catch (err) {
      console.error('Error updating state:', err);
      return jsonResponse({ error: 'Lỗi máy chủ khi lưu dữ liệu' }, 500);
    }
  }

  return jsonResponse({ error: 'Phương thức không được hỗ trợ' }, 405);
};
