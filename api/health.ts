type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

export default function handler(_request: unknown, response: ApiResponse) {
  response.status(200).json({
    ok: true,
    service: 'Maarif Asistani API',
  });
}
