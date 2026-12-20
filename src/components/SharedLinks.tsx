import { sharedLinksKey } from "@/lib/sessionReconcile";
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from './ui/button';

export function SharedLinks({ userId }: { userId?: string }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: sharedLinksKey(userId), enabled: !!userId, queryFn: async () => {
    if (!userId) return [];
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id !== userId) throw new Error('Account changed');
    const rows: { id: string; title: string | null }[] = [];
    let offset = 0;
    while (true) {
      const { data, error } = await supabase.from('shared_readings').select('id,title').eq('created_by', userId).order('id').range(offset, offset + 49);
      if (error) throw error;
      if (!data?.length) break;
      rows.push(...data); offset += data.length;
    }
    return rows;
  }});
  const deletion = useMutation({ mutationFn: async (id: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!userId || user?.id !== userId) throw new Error('Account changed');
    const { error } = await supabase.from('shared_readings').delete().eq('id', id).eq('created_by', userId);
    if (error) throw error;
  }, onSuccess: () => client.invalidateQueries({ queryKey: ['my-shared-links'] }) });
  return <div className="space-y-2 max-h-64 overflow-y-auto">
    {!userId && <p>Sign in to manage your links.</p>}
    {userId && query.isPending && <p>Loading shared links…</p>}
    {query.isError && <p role="alert">Could not load links. <Button onClick={() => query.refetch()}>Retry</Button></p>}
    {query.data?.length === 0 && <p>No shared links yet.</p>}
    {userId && query.data?.map(row => <div key={row.id} className="flex items-center gap-2">
      <a className="flex-1 underline truncate" href={`/shared/${row.id}`}>{row.title || 'Shared reading'}</a>
      <Button variant="outline" disabled={deletion.isPending} onClick={() => deletion.mutate(row.id)} aria-label={`Delete shared link ${row.title || 'Shared reading'}`}>Delete link</Button>
    </div>)}
    {deletion.isError && <p role="alert">The link was not deleted. Please retry.</p>}
  </div>;
}
