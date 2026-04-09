import { useParams } from 'react-router-dom';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();
  return <Viewer slug={slug} user={user} />;
}
