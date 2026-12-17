type Flight = {
  departure_airport: { id: string; time: string };
  arrival_airport: { id: string };
  airline: string;
  flight_number: string;
  extensions?: string[];
  operated_by?: string;
};

type Offer = {
  flights: Flight[];
  price: number;
  departure_token?: string;
  extensions?: string[];
};

type Results = {
  best_flights?: Offer[];
  other_flights?: Offer[];
  error?: string;
};

type Search = (params: URLSearchParams) => Promise<Results>;
type Leg = { airport: string; label: string; price: number; token?: string; broadSearch?: boolean };

const groups = [{ adults: '4', children: '1' }, { adults: '3', children: '2' }];
const trip = {
  engine: 'google_flights', gl: 'kr', hl: 'en', currency: 'KRW',
  arrival_id: 'KIX', type: '1', travel_class: '1',
  outbound_date: '2027-05-13', return_date: '2027-05-16',
  include_airlines: 'KE', stops: '1',
};

function legs(results: Results, returning: boolean) {
  const choices = new Map<string, Leg>();
  if (results.error === "Google Flights hasn't returned any results for this query.") return choices;
  if (results.error) throw new Error('항공권 검색 실패');
  for (const offer of [...results.best_flights ?? [], ...results.other_flights ?? []]) {
    if (offer.flights.length !== 1 || !Number.isSafeInteger(offer.price) || offer.price <= 0) continue;
    const [flight] = offer.flights;
    const { departure_airport: from, arrival_airport: to } = flight;
    const airport = returning ? to.id : from.id;
    const [day, time] = from.time.split(' ');
    const number = flight.flight_number?.replaceAll(' ', '');
    const notes = [...flight.extensions ?? [], ...offer.extensions ?? []];
    if (!['ICN', 'GMP'].includes(airport) || (returning ? from.id : to.id) !== 'KIX') continue;
    if (day !== (returning ? trip.return_date : trip.outbound_date) ||
        !/^\d{2}:\d{2}$/.test(time) || (returning ? time < '18:00' : time >= '12:00')) continue;
    if (!/^KE\d+$/.test(number) || flight.airline !== 'Korean Air' ||
        (flight.operated_by && flight.operated_by !== 'Korean Air') ||
        notes.some(note => /operated by (?!Korean Air\b)/i.test(note))) continue;
    if (!returning && !offer.departure_token) continue;

    const label = `${number} · ${time}`;
    const key = airport + label;
    if (offer.price < (choices.get(key)?.price ?? Infinity)) {
      choices.set(key, { airport, label, price: offer.price, token: offer.departure_token });
    }
  }
  return choices;
}

async function matchingLegs(search: Search, airport: string, outbound?: [Leg, Leg]) {
  const [first, second] = await Promise.all(groups.map(async (group, index) => {
    const params = new URLSearchParams({ ...trip, ...group, departure_id: airport });
    if (airport === 'GMP') {
      params.set('deep_search', 'true');
      params.set('show_hidden', 'true');
      params.set('outbound_times', '0,11');
      params.set('return_times', '18,23');
    }
    if (outbound) params.set('departure_token', outbound[index].token!);
    // 인천에서 일부 인원 조합이 항공사 필터를 쓰면 비어 있는 경우가 있다.
    // 그때만 검색 범위를 넓히고, 운항사와 시간은 legs에서 동일하게 검사한다.
    const broad = () => {
      params.delete('include_airlines');
      params.set('show_hidden', 'true');
    };
    if (outbound?.[index].broadSearch) broad();
    let choices = legs(await search(params), !!outbound);
    if (!choices.size && airport === 'ICN' && params.has('include_airlines')) {
      broad();
      choices = legs(await search(params), !!outbound);
      for (const leg of choices.values()) leg.broadSearch = true;
    }
    return choices;
  }));
  const pairs: [Leg, Leg][] = [];
  for (const [key, leg] of first) {
    const match = second.get(key);
    if (match) pairs.push([leg, match]);
  }
  return pairs;
}

type Fare = { airport: string; outbound: string; inbound: string; total: number };

export async function lowestFare(search: Search): Promise<Fare | null> {
  const departures = (await Promise.all(['ICN', 'GMP'].map(airport => matchingLegs(search, airport)))).flat();
  // 출국편에 표시된 왕복 최저가는 귀국편이 서로 다를 수 있다.
  // 두 묶음의 실제 귀국편까지 일치하는 왕복 운임만 합산한다.
  const estimate = ([a, b]: [Leg, Leg]) => a.price + b.price;
  departures.sort((a, b) => estimate(a) - estimate(b));
  let lowest: Fare | null = null;
  for (const pair of departures) {
    if (lowest && estimate(pair) >= lowest.total) break;
    const { airport, label: outbound } = pair[0];
    for (const [a, b] of await matchingLegs(search, airport, pair)) {
      if (a.airport !== airport) continue;
      const total = a.price + b.price;
      if (!lowest || total < lowest.total) lowest = { airport, outbound, inbound: a.label, total };
    }
  }
  return lowest;
}
