create table private.meta_order_attribution (
  order_id uuid primary key references public.orders(id) on delete cascade,
  fbp text,
  fbc text,
  sent_at timestamptz
);

create function public.server_save_meta_attribution(p_secret text, p_order_id uuid, p_fbp text, p_fbc text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_server(p_secret);
  insert into private.meta_order_attribution (order_id, fbp, fbc)
  values (p_order_id, p_fbp, p_fbc)
  on conflict (order_id) do nothing;
end;
$$;

create function public.server_get_meta_purchase(p_secret text, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_server(p_secret);
  return (
    select jsonb_build_object('fbp', a.fbp, 'fbc', a.fbc, 'paid_at', o.paid_at,
      'value', coalesce(o.total_amount, o.amount))
    from private.meta_order_attribution a
    join public.orders o on o.id = a.order_id
    where a.order_id = p_order_id and a.sent_at is null
      and o.status = 'paid' and o.paid_at > now() - interval '7 days'
  );
end;
$$;

create function public.server_finish_meta_purchase(p_secret text, p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_server(p_secret);
  update private.meta_order_attribution set sent_at = now(), fbp = null, fbc = null
  where order_id = p_order_id and sent_at is null;
end;
$$;

revoke execute on function public.server_save_meta_attribution(text, uuid, text, text) from public;
revoke execute on function public.server_get_meta_purchase(text, uuid) from public;
revoke execute on function public.server_finish_meta_purchase(text, uuid) from public;
grant execute on function public.server_save_meta_attribution(text, uuid, text, text) to anon, authenticated;
grant execute on function public.server_get_meta_purchase(text, uuid) to anon, authenticated;
grant execute on function public.server_finish_meta_purchase(text, uuid) to anon, authenticated;
