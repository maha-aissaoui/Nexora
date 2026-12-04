import { Link } from 'react-router-dom';
import { NoResults } from '../components/ui/States.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';

export default function NotFoundPage() {
  usePageTitle('Page not found');
  return <div className="panel"><NoResults title="Page not found" actions={<Link to="/monitoring" className="btn">Go to Monitoring</Link>}>This address does not match any page in Nexora.</NoResults></div>;
}
