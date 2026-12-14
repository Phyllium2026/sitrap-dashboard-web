create table public.equipo(email text primary key, nombre text not null, rol text not null check(rol in ('Supervisor ITO','Supervisor de Vivero','AdC MLP')), vivero text not null check(vivero in ('VMA','VQ','VSF')), administrador boolean not null default false, activo boolean not null default true, usuario uuid unique references auth.users(id), activacion text unique, vence timestamptz, creado timestamptz default now());
create table public.inventario(id int primary key check(id=1), revision bigint not null, estado jsonb not null);
create table public.movimientos(revision bigint primary key, comando uuid unique not null, responsable uuid not null references auth.users(id), fecha timestamptz default now(), evento jsonb not null, evidencia jsonb not null);
create table public.accesos(id bigint generated always as identity primary key, fecha timestamptz default now(), responsable uuid, detalle jsonb);
alter table public.equipo enable row level security;
alter table public.inventario enable row level security;
alter table public.movimientos enable row level security;
alter table public.accesos enable row level security;
revoke all on public.equipo,public.inventario,public.movimientos,public.accesos from public,anon,authenticated;
grant select,update,insert on public.equipo,public.inventario to service_role;
grant select,insert on public.movimientos,public.accesos to service_role;
create function public.registrar(p_rev bigint,p_usuario uuid,p_rol text,p_vivero text,p_estado jsonb,p_evento jsonb,p_evidencia jsonb) returns bigint language plpgsql set search_path='' as $$
declare actual bigint; begin
perform 1 from public.equipo where usuario=p_usuario and activo and rol=p_rol and vivero=p_vivero for share;
if not found then raise exception 'Acceso revocado'; end if;
select revision into actual from public.inventario where id=1 for update;
if exists(select 1 from public.movimientos where comando=(p_evento->>'commandId')::uuid) then return actual; end if;
if actual<>p_rev or (p_estado->>'revision')::bigint<>actual+1 then raise exception 'Revision desactualizada'; end if;
insert into public.movimientos(revision,comando,responsable,evento,evidencia) values(actual+1,(p_evento->>'commandId')::uuid,p_usuario,p_evento,p_evidencia);
update public.inventario set revision=actual+1,estado=p_estado where id=1;
return actual+1;end;$$;
revoke all on function public.registrar(bigint,uuid,text,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.registrar(bigint,uuid,text,text,jsonb,jsonb,jsonb) to service_role;
insert into public.inventario values(1,0,'{"schema":1,"version":"2.2","revision":0,"lots":[],"positions":[],"orders":[],"transfers":[],"returns":[],"events":[],"dispatches":[],"locations":[],"feedback":[],"extra":[]}');

