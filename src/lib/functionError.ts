/** What a failed backend call actually said, without the library's raw wording. */
export async function readFunctionError(error: unknown): Promise<{ status?: number; message?: string }> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!response || typeof (response as Response).status !== 'number') return {};
  const status = (response as Response).status;
  try {
    const body = await (response as Response).clone().json();
    return { status, message: typeof body?.error === 'string' ? body.error : undefined };
  } catch {
    return { status };
  }
}
