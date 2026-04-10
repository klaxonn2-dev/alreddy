import { createClient, LiveList, LiveMap } from '@liveblocks/client';
import { createRoomContext } from '@liveblocks/react';
import { supabase } from './lib/supabase';

export type Stroke = {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  slideIndex: number;
};

type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
};

type Storage = {
  currentSlide: number;
  presenterId: string | null;             // userId — for name display
  presenterConnectionId: number | null;   // connectionId — for tab identity
  joined: LiveMap<string, number>;        // userId → joinTimestamp (ms)
  strokes: LiveList<Stroke>;
};

type UserMeta = {
  id: string;
  info: { name: string; avatar: string; role: string };
};

type RoomEvent = { type: 'CONFETTI'; seed: number };

const client = createClient({
  authEndpoint: async (room) => {
    const { data: { session } } = await supabase.auth.getSession();
    const resp = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/liveblocks-auth`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ room }),
      }
    );
    return resp.json();
  },
});

export const {
  RoomProvider,
  useMyPresence,
  useUpdateMyPresence,
  useStorage,
  useMutation,
  useOthers,
  useSelf,
  useBroadcastEvent,
  useEventListener,
} = createRoomContext<Presence, Storage, UserMeta, RoomEvent>(client);
