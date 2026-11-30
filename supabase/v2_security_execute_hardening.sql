-- MATH RACING V2 SECURITY EXECUTE HARDENING
-- Public helper functions must not be executable by unauthenticated callers.
revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

-- Trigger-only function; callers must not invoke it directly.
revoke all on function public.handle_new_profile() from public, anon, authenticated;
