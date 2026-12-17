import { database } from '@/lib/supabase/server';
import { FlightFareCard } from './flight-fare-card';

export async function DailyFlightFares() {
  const { data } = await database()
    .from('daily_flight_fares')
    .select('day, checked_at, state, total, airport, outbound, inbound, report')
    .order('day', { ascending: false });

  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  return <FlightFareCard records={data} today={today} />;
}
