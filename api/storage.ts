import {createClient} from '@supabase/supabase-js';

type ApiRequest = {
  body?: unknown;
  method?: string;
  query?: Record<string, string | string[] | undefined>;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  end: () => void;
};

type StorageAction =
  | 'createSignedDownloadUrl'
  | 'createSignedUploadUrl'
  | 'list';

type StorageBody = {
  action?: StorageAction;
  contentType?: string;
  path?: string;
  prefix?: string;
  upsert?: boolean;
};

const getString = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const getSupabaseStorage = () => {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'maarif-files';

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY environment değişkenleri zorunlu.',
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {persistSession: false},
  });

  return {bucket, storage: supabase.storage.from(bucket)};
};

const parseBody = (body: unknown): StorageBody => {
  if (!body) {
    return {};
  }

  if (typeof body === 'string') {
    return JSON.parse(body) as StorageBody;
  }

  return body as StorageBody;
};

export default async function handler(request: ApiRequest, response: ApiResponse) {
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  response.setHeader('Access-Control-Allow-Origin', '*');

  if (request.method === 'OPTIONS') {
    response.status(204).end();
    return;
  }

  try {
    const {bucket, storage} = getSupabaseStorage();

    if (request.method === 'GET') {
      const prefix = getString(request.query?.prefix) ?? '';
      const {data, error} = await storage.list(prefix, {
        limit: 100,
        sortBy: {column: 'name', order: 'asc'},
      });

      if (error) {
        throw error;
      }

      response.status(200).json({bucket, files: data});
      return;
    }

    if (request.method !== 'POST') {
      response.status(405).json({error: 'Sadece GET, POST ve OPTIONS desteklenir.'});
      return;
    }

    const body = parseBody(request.body);

    if (body.action === 'list') {
      const {data, error} = await storage.list(body.prefix ?? '', {
        limit: 100,
        sortBy: {column: 'name', order: 'asc'},
      });

      if (error) {
        throw error;
      }

      response.status(200).json({bucket, files: data});
      return;
    }

    if (!body.path) {
      response.status(400).json({error: 'path alanı zorunlu.'});
      return;
    }

    if (body.action === 'createSignedUploadUrl') {
      const {data, error} = await storage.createSignedUploadUrl(body.path, {
        upsert: body.upsert ?? true,
      });

      if (error) {
        throw error;
      }

      response.status(200).json({
        bucket,
        contentType: body.contentType,
        path: data.path,
        signedUrl: data.signedUrl,
        token: data.token,
      });
      return;
    }

    if (body.action === 'createSignedDownloadUrl') {
      const {data, error} = await storage.createSignedUrl(body.path, 60 * 15);

      if (error) {
        throw error;
      }

      response.status(200).json({
        bucket,
        path: body.path,
        signedUrl: data.signedUrl,
      });
      return;
    }

    response.status(400).json({error: 'Geçerli bir action gönderilmedi.'});
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : 'Beklenmeyen API hatası.',
    });
  }
}
