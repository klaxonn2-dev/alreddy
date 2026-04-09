import { useParams } from 'react-router-dom';
import { LiveList } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();

  return (
    <RoomProvider
      id={`deck-${slug}`}
      initialPresence={{
        cursor: null,
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
        avatar: user.user_metadata?.avatar_url || '',
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: null,
        presenterName: '',
        strokes: new LiveList([]),
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
