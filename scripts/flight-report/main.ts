import { koreaDay, publish, scan } from './report';

if (koreaDay() >= '2027-05-13') {
  console.log('여행 출발일 이후에는 조회하지 않습니다.');
} else if (process.argv[2] === 'scan') {
  await scan();
} else if (process.argv[2] === 'publish') {
  await publish(process.argv[3] ?? '');
} else {
  throw new Error('scan 또는 publish 명령이 필요합니다.');
}
