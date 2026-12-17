import 'server-only';

import { database } from '@/lib/supabase/server';
import { isCheckItem, isCommentTopic, sharedItems } from './catalog';
import type { PreparationSnapshot } from './types';

// memberId는 클라이언트 입력이 아니라 상위 앱에서 검증한 로그인 세션에서 받는다.
async function getActor(memberId: string) {
  const { data, error } = await database().from('family_members')
    .select('id, name').eq('id', memberId).single();
  if (error) throw error;
  return data;
}

export async function getPreparation(memberId: string): Promise<PreparationSnapshot> {
  const actor = await getActor(memberId);
  const db = database();
  const [shared, comments] = await Promise.all([
    db.from('preparation_shared_checks').select('item_id, completed'),
    db.from('preparation_comments').select('id, topic, body, created_at, member_id, family_members!inner(name)')
      .order('created_at').order('id'),
  ]);
  for (const result of [shared, comments]) if (result.error) throw result.error;
  const states = (rows: { item_id: string; completed: boolean }[] | null) =>
    Object.fromEntries((rows ?? []).map(row => [row.item_id, row.completed]));
  return {
    canEditShared: actor.name === '김영욱',
    shared: states(shared.data),
    comments: (comments.data ?? []).map(row => ({
      id: row.id, topic: row.topic, body: row.body, author: row.family_members.name, canEdit: row.member_id === actor.id, createdAt: row.created_at,
    })),
  };
}

export async function setPreparationCheck(memberId: string, scope: string, itemId: string, completed: boolean) {
  if (!isCheckItem(scope, itemId) || typeof completed !== 'boolean') throw new Error('올바른 준비 항목이 아닙니다.');
  const actor = await getActor(memberId);
  const db = database();
  const value = { item_id: itemId, completed, updated_at: new Date().toISOString() };
  if (actor.name !== '김영욱') throw new Error('공동 준비는 김영욱 님만 변경할 수 있어요.');
  const { error } = await db.from('preparation_shared_checks').upsert(value, { onConflict: 'item_id' });
  if (error) throw error;
}

export async function addPreparationComment(memberId: string, topic: string, body: string) {
  if (!isCommentTopic(topic) || !body.trim() || body.trim().length > 2000) throw new Error('의견을 1~2,000자 사이로 입력해 주세요.');
  await getActor(memberId);
  const { error } = await database().from('preparation_comments').insert({ member_id: memberId, topic, body: body.trim() });
  if (error) throw error;
}

export async function editPreparationComment(memberId: string, commentId: string, body: string) {
  const trimmed = body.trim();
  if (!trimmed || trimmed.length > 2000) throw new Error('의견을 1~2,000자 사이로 입력해 주세요.');
  // 작성자 조건을 갱신 쿼리에 함께 넣어, 다른 사람의 ID를 보내도 변경하지 않는다.
  const { data, error } = await database().from('preparation_comments')
    .update({ body: trimmed }).eq('id', commentId).eq('member_id', memberId).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('본인이 작성한 의견만 수정할 수 있어요.');
}

// 홈에서도 같은 공동 완료 상태를 집계한다. 가족·개별 보관 데이터는 집계하지 않는다.
export async function getPreparationProgress() {
  const { count, error } = await database().from('preparation_shared_checks')
    .select('item_id', { count: 'exact', head: true }).eq('completed', true);
  if (error) throw error;
  return { shared: { completed: count ?? 0, total: sharedItems.length } };
}

export async function getPreparationItemProgress() {
  const { data, error } = await database().from('preparation_shared_checks').select('item_id').eq('completed', true);
  if (error) throw error;
  return {
    shared: sharedItems.map(item => ({ ...item, completed: data.some(row => row.item_id === item.id) ? 1 : 0, total: 1 })),
  };
}
