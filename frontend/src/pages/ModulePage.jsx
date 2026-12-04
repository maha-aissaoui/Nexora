import { Link } from 'react-router-dom';
import { Play, Workflow } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { EmptyState } from '../components/ui/States.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';

// Navigation integration point for modules owned by Person 2.
export function ModulePage({ title, icon: Icon, children }) {
  usePageTitle(title);
  return (
    <>
      <PageHeader title={title} />
      <div className="panel"><EmptyState icon={Icon} title={`${title} is not part of this build`} actions={<Link to="/incidents" className="btn">Go to incidents</Link>}>{children}</EmptyState></div>
    </>
  );
}
export const WorkflowsPage = () => <ModulePage title="Workflows" icon={Workflow}>This module is delivered separately. Incident detail pages link here for suggested workflows.</ModulePage>;
export const ExecutionsPage = () => <ModulePage title="Executions" icon={Play}>This module is delivered separately. It will list workflow runs for the incidents managed here.</ModulePage>;
