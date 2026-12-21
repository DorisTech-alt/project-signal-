export function formatStatus(value: string): string {
  const labels: Record<string,string> = { requester:'Member', admin:'Administrator', moderator:'Moderator', editor:'News editor', community_moderator:'Community moderator', campaign_reviewer:'Campaign reviewer', finance_reviewer:'Finance reviewer', support:'Support', provider:'Service provider', declined_with_reason:'Declined', pending_review:'Awaiting review', pending_funding:'Awaiting funding' };
  return labels[value] ?? value.replace(/_/g,' ').replace(/^./, letter=>letter.toUpperCase());
}
