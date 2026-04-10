import { useParams } from 'react-router-dom';
import { LiveList, LiveMap } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();

  return (
    <RoomProvider
      id={`deck-${slug}-v2`}
      initialPresence={{
        cursor: null,
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
        avatar: user.user_metadata?.avatar_url || '',
        role: '',
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: null,
        presenterConnectionId: null,
        joined: new LiveMap([]),
        strokes: new LiveList([]),
        slideOrder: null,
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
