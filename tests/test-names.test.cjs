// 테스트 이름 정적 추출(lib/test-names.cjs): 프리셋 언어별 표본
const test = require('node:test');
const assert = require('node:assert/strict');

const { extractTests, guessKind } = require('../plugins/team-tdd/scripts/lib/test-names.cjs');
const names = (list) => list.map((t) => t.name);
const byName = (list, n) => {
  const t = list.find((x) => x.name === n);
  assert.ok(t, `${n} 가 없다. 있는 것: ${names(list).join(' / ')}`);
  return t;
};

const JS = `
import { describe, it, expect } from 'vitest';
const test = require('node:test');
describe('주문 등록', () => {
  it('미로그인이면 401', async () => {
    expect(foo.test('x')).toBe(true);
  });
  // it('주석 처리된 테스트', () => {});
  /* test('블록 주석', () => {}); */
  describe("입력 검사", () => {
    test.each([[1], [2]])('수량 %s 는 거부', (q) => {});
    it.skip(\`이름 \${x} 동적\`, () => {});
    const s = "it('문자열 안', () => {})";
  });
  it.todo('나중에');
});
test('바깥 테스트', () => {});
`;

test('JS(Vitest·Jest·Jasmine·node --test): describe 중첩은 ::, each·템플릿 보간은 동적, 주석·문자열·메서드 호출은 빼고 todo 는 메모', () => {
  const t = extractTests(JS, 'src/order.test.ts');
  assert.deepEqual(names(t), ['주문 등록::미로그인이면 401', '주문 등록::입력 검사::수량 %s 는 거부', '주문 등록::입력 검사::이름 ${x} 동적', '주문 등록::나중에', '바깥 테스트']);
  assert.equal(byName(t, '주문 등록::미로그인이면 401').title, '미로그인이면 401');
  assert.deepEqual(byName(t, '주문 등록::미로그인이면 401').path, ['주문 등록', '미로그인이면 401']);
  assert.equal(byName(t, '주문 등록::미로그인이면 401').dynamic, false);
  assert.equal(byName(t, '주문 등록::입력 검사::수량 %s 는 거부').dynamic, true);
  assert.equal(byName(t, '주문 등록::입력 검사::이름 ${x} 동적').dynamic, true);
  assert.match(byName(t, '주문 등록::나중에').note, /todo/);
});

test('JS: 확장자 .js·.jsx·.tsx·.mjs·.cjs·.vue 도 같은 규칙, Jasmine fdescribe·fit·xit', () => {
  for (const ext of ['js', 'jsx', 'tsx', 'mjs', 'cjs', 'vue']) assert.deepEqual(names(extractTests("it('a', () => {})", `a.spec.${ext}`)), ['a'], ext);
  assert.deepEqual(names(extractTests("fdescribe('묶음', () => { fit('하나', () => {}); xit('둘', () => {}); });", 'a.spec.ts')), ['묶음::하나', '묶음::둘']);
});

test('JS: 첫 인자가 문자열이 아니면 원문 그대로 동적', () => {
  const t = extractTests('describe(Order.name, () => { it(caseName, () => {}); });', 'a.test.js');
  assert.deepEqual(names(t), ['Order.name::caseName']);
  assert.equal(t[0].dynamic, true);
});

const JAVA = `
package order;

@DisplayName("주문 서비스")
class OrderServiceTest {
    @Test
    @DisplayName("미로그인이면 401")
    void unauthorized() {}

    @Test
    void createsOrder() { String s = "@Test void fake() {}"; }

    @ParameterizedTest
    @ValueSource(ints = {0, -1})
    void rejectsQuantity(int q) {}

    // @Test void commented() {}

    @Nested
    @DisplayName("취소")
    class Cancel {
        @DisplayName("배송 전이면 취소된다")
        @Test
        public void beforeShipping() throws Exception {}
    }

    @org.junit.jupiter.api.Test
    void fullyQualified() {}

    private void helper() {}
}
`;

test('Java(JUnit 5·4): @DisplayName 우선, 없으면 메서드 이름, @Nested 는 ::, 매개변수 테스트 메모, 주석·문자열 안은 빼기', () => {
  const t = extractTests(JAVA, 'src/test/java/order/OrderServiceTest.java');
  assert.deepEqual(names(t), ['주문 서비스::미로그인이면 401', '주문 서비스::createsOrder', '주문 서비스::rejectsQuantity', '주문 서비스::취소::배송 전이면 취소된다', '주문 서비스::fullyQualified']);
  assert.match(byName(t, '주문 서비스::rejectsQuantity').note, /매개변수/);
  assert.equal(byName(t, '주문 서비스::createsOrder').dynamic, false);
});

test('Java: 클래스 @DisplayName 이 없으면 클래스 이름', () => {
  const t = extractTests('public class FooTest {\n  @Test\n  public void a() {}\n}\n', 'FooTest.java');
  assert.deepEqual(names(t), ['FooTest::a']);
});

const KOTLIN = `
class OrderTest {
    @Test
    fun \`미로그인이면 401\`() {}

    @Test
    @DisplayName("수량 0 은 거부")
    fun rejectsZero() = runTest {}

    fun helper() {}
}
`;

test('Kotlin: 백틱 이름·@DisplayName·메서드 이름', () => {
  assert.deepEqual(names(extractTests(KOTLIN, 'src/test/kotlin/OrderTest.kt')), ['OrderTest::미로그인이면 401', 'OrderTest::수량 0 은 거부']);
});

const PY = `
import pytest

def test_미로그인이면_401(client):
    """미로그인이면 401 을 준다"""
    assert True

@pytest.mark.parametrize("q", [0, -1])
def test_quantity_rejected(
    q,
):
    pass

class TestCancel:
    def test_before_shipping(self):
        '''배송 전 취소'''
    def helper(self):
        pass

async def test_async_ok():
    pass

def helper_test():
    pass

class Helper:
    def test_not_collected(self):
        pass
`;

test('pytest: test_ 함수, Test 클래스 안은 클래스::함수, 독스트링 첫 줄, parametrize 메모', () => {
  const t = extractTests(PY, 'tests/test_order.py');
  assert.deepEqual(names(t), ['test_미로그인이면_401', 'test_quantity_rejected', 'TestCancel::test_before_shipping', 'test_async_ok']);
  assert.equal(byName(t, 'test_미로그인이면_401').doc, '미로그인이면 401 을 준다');
  assert.equal(byName(t, 'TestCancel::test_before_shipping').doc, '배송 전 취소');
  assert.match(byName(t, 'test_quantity_rejected').note, /매개변수/);
});

const CS = `
namespace Order.Tests;

public class OrderServiceTests
{
    [Fact(DisplayName = "미로그인이면 401")]
    public async Task Unauthorized() { }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void RejectsQuantity(int q) { }

    [Test]
    [TestCase(1)]
    [TestCase(2)]
    public void NUnitCase(int x) { }

    [TestMethod("MSTest 이름")]
    public void MsTest() { }

    [Test(Description = "NUnit 설명")]
    public void Described() { }

    private void Helper() { }
}
`;

test('.NET(xUnit·NUnit·MSTest): DisplayName·Description·TestMethod 이름, 없으면 메서드 이름, 데이터 행은 메모', () => {
  const t = extractTests(CS, 'tests/Order.Tests/OrderServiceTests.cs');
  assert.deepEqual(names(t), ['OrderServiceTests::미로그인이면 401', 'OrderServiceTests::RejectsQuantity', 'OrderServiceTests::NUnitCase', 'OrderServiceTests::MSTest 이름', 'OrderServiceTests::NUnit 설명']);
  assert.match(byName(t, 'OrderServiceTests::RejectsQuantity').note, /매개변수/);
  assert.match(byName(t, 'OrderServiceTests::NUnitCase').note, /TestCase 2개/);
});

const DART = `
void main() {
  group('주문 화면', () {
    testWidgets('목록을 보여 준다', (tester) async {});
    test('수량 $q 는 거부', () {});
  });
  test("바깥", () {});
}
`;

test('Flutter: group·test·testWidgets, $ 보간은 동적', () => {
  const t = extractTests(DART, 'test/order_test.dart');
  assert.deepEqual(names(t), ['주문 화면::목록을 보여 준다', '주문 화면::수량 $q 는 거부', '바깥']);
  assert.equal(byName(t, '주문 화면::수량 $q 는 거부').dynamic, true);
  assert.equal(byName(t, '바깥').dynamic, false);
});

test('모르는 확장자는 빈 목록', () => {
  assert.deepEqual(extractTests("it('a', () => {})", 'README.md'), []);
});

test('guessKind: 이름 낱말로 구분 추정(권한·경계·오류, 나머지 정상)', () => {
  assert.equal(guessKind('미로그인이면 401'), '권한');
  assert.equal(guessKind('returns 403 when forbidden'), '권한');
  assert.equal(guessKind('권한 없는 사용자는 볼 수 없다'), '권한');
  assert.equal(guessKind('최대 길이 100자'), '경계');
  assert.equal(guessKind('빈 목록'), '경계');
  assert.equal(guessKind('수량 0 은 거부'), '오류');
  assert.equal(guessKind('잘못된 형식이면 400'), '오류');
  assert.equal(guessKind('목록을 보여 준다'), '정상');
});
