-- Customers can sign in with a mobile number. Deleting the account must also free that number:
-- otherwise it stays behind, and the same number could never open a new account.
create or replace function public.erase_auth_footprint(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.revoke_user_sessions(p_user_id);
  delete from auth.identities where user_id = p_user_id;
  update auth.users
     set phone = null, phone_confirmed_at = null, phone_change = '', phone_change_token = ''
   where id = p_user_id and (phone is not null or phone_change <> '');
end;
$$;

revoke execute on function public.erase_auth_footprint(uuid) from public, anon, authenticated;
grant execute on function public.erase_auth_footprint(uuid) to service_role;
