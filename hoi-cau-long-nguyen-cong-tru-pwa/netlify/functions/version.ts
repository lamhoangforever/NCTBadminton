import { jsonResponse, readDatabaseStrong } from './_shared';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Phương thức không được hỗ trợ' }, 405);
  }

  try {
    const { data, etag } = await readDatabaseStrong();
    return jsonResponse({
      version: data.version,
      updatedAt: data.updatedAt,
      etag,
    });
  } catch (err) {
    console.error('Error reading version:', err);
    return jsonResponse({ error: 'Không thể kiểm tra phiên bản dữ liệu' }, 500);
  }
};
