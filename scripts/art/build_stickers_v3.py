"""이모티콘 3판: 6묶음 × 27개 · 자르기(slice.py) → 문구 얹기(caption.py) → webp → sets.json (앱이 이름·검색에 씀)
말랑 커플(couple)은 2판 그림 그대로 · 나머지는 art-src/stk3-*.png (art-src/make-v3.sh)
사용법: python3 scripts/art/build_stickers_v3.py"""
import glob, json, os, shutil, subprocess, sys
from PIL import Image

os.chdir(os.path.join(os.path.dirname(__file__), '..', '..'))
A = 'src/renderer/src/assets/stickers'
T = 'test-output/slice3'
J = 'art-src/fonts/Jua-Regular.ttf'
G = 'art-src/fonts/Gaegu-Bold.ttf'
SETS = [
    ('couple', '말랑 커플', J, '#6b4a3a', 'stk2-couple',
     '안녕!|고마워|미안해ㅠ|사랑해|ㅇㅋ|좋아!|ㅋㅋㅋㅋ|엉엉|흥!/잘 자|굿모닝|보고 싶어|뭐 해?|화이팅!|축하해!|헐|배고파|수고했어/이거 어때?|계약 완료!|예산 초과...|같이 가자!|고민 중|결혼하자!|최고야|부끄|기다릴게'),
    ('cat', '냥냥 부부 (준비 현실)', J, '#5f557f', 'stk3-cat',
     '견적 왔어|투어 가자!|드레스 골랐어|턱시도 어때?|상견례 떨려|청첩장 나왔다!|하객 몇 명?|계약금 입금!|할인 받았다!/서비스 챙겨!|가봉하러 가|촬영 날!|반지 보러 갈래?|신혼여행 어디?|집 보러 가자|혼수 뭐 사지|체크리스트 했어?|일정 잡자/D-day!|리허설 중|머리 아파|정산하자|거의 다 왔어|우리 잘하고 있어|꿀잠 필요|결혼식 끝!|신혼 시작'),
    ('ham', '햄찌 커플 (애정)', J, '#c0612b', 'stk3-ham',
     '보고 싶어|뽀뽀|안아줘|데리러 갈게|오늘 예뻐|멋있어!|질투나|삐졌어|화 풀어/내가 미안해|쓰담쓰담|너밖에 없어|맛있는 거 먹자|데이트 가자|손잡자|꿈에서 만나|힘내!|기대돼/떨린다|애교 발사|메롱|하트 뿅|늘 고마워|나만 봐|같이 있자|영원히|사랑해 많이'),
    ('pen', '펭펭 커플 (일상 답장)', J, '#2f6aa3', 'stk3-pen',
     'ㅇㅇ|넵!|잠깐만|가는 중|출근 중|퇴근!|회의 중|밥 먹었어?|전화 돼?/집 도착|씻고 올게|늦어서 미안|확인!|피곤해|커피 수혈|비 온다|운동 중|택배 왔다/대박|진짜?|몰라~|아니야|바빠ㅠ|오케이 접수|이따 얘기해|좋은 아침|오늘도 수고'),
    ('baby', '아기 부부 (감정)', J, '#c2577a', 'stk3-baby',
     '감동이야|설렌다|심쿵|깜짝이야|졸려|배불러|신난다|억울해|토닥토닥/우쭈쭈|칭찬해|꺄아!|시무룩|뿌듯|부탁해|빨리 와|냠냠|꼭 안아/기분 최고|몰래 보기|놀자!|응원해|쪽|행복해|코~ 잘게|힘들어ㅠ|다 잘될 거야'),
    ('smug', '킹받는 커플 (장난)', G, '#222222', 'stk3-smug',
     '어쩔티비|응 아니야|그래서?|내 말 맞지?|됐거든|킹받네|너무해~|웃기시네|쳇/돈 없음|또 샀어?|내가 왜?|기억 안 남|그건 좀..|안 들려~|칭찬해라|졌다..|째릿/계산은 너|치킨은 진리|드레스 핏..|예산 펑|양가 전화 옴|할 일 산더미|천재인 듯|오늘은 쉼|내가 최고'),
]
only = sys.argv[1:]  # 일부 묶음만 다시 만들 때
for key, _, _, _, src, _ in SETS:
    for part in 'abc':
        if not glob.glob(f'art-src/{src}-{part}_*.png'):
            sys.exit(f'그림 없음: {src}-{part}')
os.makedirs(T, exist_ok=True)
out = []
for key, name, font, color, src, caps in SETS:
    parts = caps.split('/')
    labels = [c for p in parts for c in p.split('|')]
    assert len(labels) == 27, (key, len(labels))
    out.append({'key': key, 'name': name, 'labels': labels})
    if only and key not in only:
        continue
    d = os.path.join(A, key)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    for n, part in enumerate('abc'):
        img = sorted(glob.glob(f'art-src/{src}-{part}_*.png'))[-1]
        cut = f'{T}/{key}-{part}'
        shutil.rmtree(cut, ignore_errors=True)
        subprocess.run(['python3', 'scripts/art/slice.py', img, '3', '3', cut, '360'], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(['python3', 'scripts/art/caption.py', cut, d, font, color, parts[n], str(n * 9)], check=True, stdout=subprocess.DEVNULL)
    for i in range(27):
        p = f'{d}/{i}.png'
        Image.open(p).save(f'{d}/{i}.webp', 'WEBP', quality=82, method=6)
        os.remove(p)
    print(key, 'ok')
json.dump(out, open(f'{A}/sets.json', 'w'), ensure_ascii=False, indent=1)
print('sets.json', [o['key'] for o in out])
