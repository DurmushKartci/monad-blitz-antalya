'use client';
import { useEffect, useState } from 'react';
import type { Connection, Panel, UserResponse } from '@gunes-payi/shared';
import { useAccount } from './useAccount';
import { readCreated } from './util';

/** Hesaptaki tek panel/bağlantıyı bulur; yeni kaydedilmişse oturum önbelleğinden tamamlar. */
export function useItem<K extends 'panel' | 'connection'>(kind: K, id: string) {
  type T = K extends 'panel' ? Panel : Connection;
  const acc = useAccount();
  const [local, setLocal] = useState<T | null>(null);
  const [stash, setStash] = useState<T | null>(null);
  useEffect(() => { setStash(readCreated<T>(kind, id)); }, [kind, id]);
  const list = (acc.data ? (kind === 'panel' ? acc.data.panels : acc.data.connections) : []) as T[];
  const found = local ?? list.find((x) => x.id === id) ?? stash;
  return { ...acc, item: found as T | null, setItem: setLocal as (v: T) => void, data: acc.data as UserResponse | null };
}
