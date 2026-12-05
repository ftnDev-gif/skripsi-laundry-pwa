import { getAllServicesForAdmin } from '@/actions/service';
import ServiceManagerClient from './ServiceManagerClient';

export const dynamic = 'force-dynamic';

export default async function SettingsServicesPage() {
  const services = await getAllServicesForAdmin();

  return <ServiceManagerClient initialServices={services} />;
}
