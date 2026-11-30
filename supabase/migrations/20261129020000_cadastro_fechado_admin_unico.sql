-- Cadastro de novos negócios fechado por enquanto (só o administrador da plataforma cria).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.crm_create_company'::regproc);
  if position('temporariamente fechados' in d) = 0 then
    d := replace(d, 'if uid is null then raise exception ''Entre para criar um negócio.''',
      'if not public.crm_is_platform_admin() then raise exception ''Novos cadastros estão temporariamente fechados.'' using errcode = ''42501''; end if;
  if uid is null then raise exception ''Entre para criar um negócio.''');
    if position('temporariamente fechados' in d) = 0 then raise exception 'Trecho não encontrado'; end if;
    execute d;
  end if;
end $$;

-- Acesso master da plataforma: somente admin@example.com.
delete from public.crm_platform_admins where lower(email) <> 'admin@example.com';
