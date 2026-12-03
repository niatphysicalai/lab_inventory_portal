import { redirect } from 'next/navigation';

/** `/cm/requests/campus` is the "Requests to campuses" tab of Requests. */
export default function CampusRequestsIndex() {
  redirect('/cm/requests?tab=campus');
}
