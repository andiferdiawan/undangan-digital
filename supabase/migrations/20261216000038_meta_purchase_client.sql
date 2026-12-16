-- Meta Conversions API: event website wajib membawa client_user_agent (dan sebaiknya client_ip_address).
-- Keduanya diambil dari request checkout di browser pembeli (callback Tripay datang dari server Tripay, jadi
-- tidak bisa dipakai), disimpan bersama cookie _fbp/_fbc, dan dihapus lagi setelah Purchase terkirim.
--
-- Urutan pemasangan: jalankan migrasi ini dulu, baru deploy kode. Parameter baru punya nilai bawaan,
-- jadi kode lama (4 argumen) tetap jalan selama jeda itu.

alter table private.meta_order_attribution
  add column if not exists client_user_agent text check (char_length(client_user_agent) <= 1000),
  add column if not exists client_ip text check (char_length(client_ip) <= 45);

drop function if exists public.server_save_meta_attribution(text, uuid, text, text);
create or replace function public.server_save_meta_attribution(
  p_secret text, p_order_id uuid, p_fbp text, p_fbc text,
  p_user_agent text default null, p_ip text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_server(p_secret);
  insert into private.meta_order_attribution (order_id, fbp, fbc, client_user_agent, client_ip)
  values (p_order_id, p_fbp, p_fbc, left(p_user_agent, 1000), left(p_ip, 45))
  on conflict (order_id) do nothing;
end;
$$;

create or replace function public.server_get_meta_purchase(p_secret text, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_server(p_secret);
  return (
    select jsonb_build_object('fbp', a.fbp, 'fbc', a.fbc, 'client_user_agent', a.client_user_agent,
      'client_ip', a.client_ip, 'paid_at', o.paid_at, 'value', coalesce(o.total_amount, o.amount))
    from private.meta_order_attribution a
    join public.orders o on o.id = a.order_id
    where a.order_id = p_order_id and a.sent_at is null
      and o.status = 'paid' and o.paid_at > now() - interval '7 days'
  );
end;
$$;

-- Setelah terkirim, data pengenal pembeli tidak disimpan lagi
create or replace function public.server_finish_meta_purchase(p_secret text, p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_server(p_secret);
  update private.meta_order_attribution
  set sent_at = now(), fbp = null, fbc = null, client_user_agent = null, client_ip = null
  where order_id = p_order_id and sent_at is null;
end;
$$;

revoke execute on function public.server_save_meta_attribution(text, uuid, text, text, text, text) from public;
grant execute on function public.server_save_meta_attribution(text, uuid, text, text, text, text) to anon, authenticated;
