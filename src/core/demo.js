import { airport } from './directory.js'
import { angle, point } from './geometry.js'
import { utc } from './time.js'
import { stages } from './flights.js'

export function demoRows() {
  const examples = [
    '240113 DLH 400 FRA JFK',
    '240121 DLH 401 JFK FRA',
    '240309 DLH 1124 FRA BCN',
    '240316 DLH 1125 BCN FRA',
    '240524 THY 1592 FRA IST',
    '240525 THY 60 IST KUL',
    '240603 SIA 107 KUL SIN',
    '240607 SIA 326 SIN FRA',
    '240721 BAW 907 FRA LHR',
    '240725 BAW 916 LHR FRA',
    '240918 DLH 716 FRA HND',
    '240929 DLH 717 HND FRA',
    '241218 DLH 590 FRA NBO',
    '241227 DLH 591 NBO FRA',
    '250203 DLH 454 FRA SFO',
    '250211 UAL 674 SFO LAX',
    '250216 DLH 457 LAX FRA',
    '250312 DLH 1168 FRA LIS',
    '250319 TAP 574 LIS FRA',
    '250426 KLM 1816 FRA AMS',
    '250428 KLM 641 AMS JFK',
    '250506 DAL 102 JFK FRA',
    '250619 UAE 46 FRA DXB',
    '250622 UAE 372 DXB BKK',
    '250707 THA 920 BKK FRA',
    '250822 DLH 1040 FRA CDG',
    '250825 AFR 1518 CDG FRA',
    '250912 THY 1592 FRA IST',
    '250917 THY 1593 IST FRA',
    '251101 DLH 230 FRA FCO',
    '251105 DLH 231 FCO FRA',
    '251207 DLH 778 FRA SIN',
    '251214 SIA 326 SIN FRA',
    '260116 DLH 400 FRA JFK',
    '260120 DAL 2454 JFK MIA',
    '260127 DLH 463 MIA FRA',
    '260414 BAW 907 FRA LHR',
    '260421 BAW 916 LHR FRA',
    '260526 DLH 716 FRA HND',
    '260603 JAL 93 HND ICN',
    '260608 DLH 713 ICN FRA',
    '260718 DLH 1124 FRA BCN',
    '260724 DLH 1125 BCN FRA',
    '260902 THY 1592 FRA IST',
    '260910 THY 1593 IST FRA',
    '261015 UAE 46 FRA DXB',
    '261018 UAE 384 DXB HKG',
    '261025 DLH 797 HKG FRA',
  ]
  function stamp(t, z) {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: z,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .format(t)
      .replace(' ', 'T')
  }
  const completed = examples.map((entry, i) => {
    const [day, Airline, Flight, From, To] = entry.split(' '),
      a = airport(From),
      b = airport(To)
    const km = 6371 * angle(point(a), point(b)),
      airtime = Math.round((km / 833) * 60) + 24
    const date = '20' + day.slice(0, 2) + '-' + day.slice(2, 4) + '-' + day.slice(4)
    const t = utc(date + 'T' + String(8 + ((i * 7) % 14)).padStart(2, '0') + ':00', a[4])
    const delay = [8, 31, 3, -4, 9, 24, 7, 5, 16][i % 9],
      taxi = 10 + (i % 10)
    const r = {
      Date: date,
      Airline,
      Flight,
      From,
      To,
      'Dep Gate': 'A' + ((i % 24) + 1),
      'Dep Terminal': '1',
      'Arr Terminal': '2',
      Seat: (i % 26) + 1 + 'ABC'[i % 3],
      'Seat Type': ['WINDOW', 'MIDDLE', 'AISLE'][i % 3],
      'Cabin Class': i % 7 ? 'ECONOMY' : 'BUSINESS',
      'Flight Reason': i % 4 ? 'LEISURE' : 'BUSINESS',
      'Aircraft Type Name':
        km > 4800
          ? ['Airbus A350-900', 'Boeing 777-300 ER', 'Boeing 747-8'][i % 3]
          : ['Airbus A320', 'Boeing 737-800'][i % 2],
    }
    stages.forEach((s, j) => {
      const zone = (j < 2 ? a : b)[4]
      r[s + ' (Scheduled)'] = stamp(t + [0, 17, airtime + 25, airtime + 32][j] * 60000, zone)
      r[s + ' (Actual)'] = stamp(
        t + (delay + [0, taxi, taxi + airtime, taxi + airtime + 6][j]) * 60000,
        zone,
      )
    })
    return r
  })
  const first = new Date()
  first.setUTCDate(first.getUTCDate() + 5)
  first.setUTCHours(16, 30, 0, 0)
  const plans = [
    ['DLH', '716', 'FRA', 'HND', 0, 810],
    ['JAL', '93', 'HND', 'ICN', 970, 155],
    ['DLH', '713', 'ICN', 'FRA', 15840, 840],
  ]
  const upcoming = plans.map(([Airline, Flight, From, To, offset, minutes]) => {
    const start = first.getTime() + offset * 60000
    const departure = stamp(start, airport(From)[4])
    return {
      Date: departure.slice(0, 10),
      Airline,
      Flight,
      From,
      To,
      'Gate Departure (Scheduled)': departure,
      'Gate Arrival (Scheduled)': stamp(start + minutes * 60000, airport(To)[4]),
    }
  })
  return completed.concat(upcoming)
}
