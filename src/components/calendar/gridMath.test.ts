import { DEFAULT_DURATION_MIN, fitRange, layoutDay, resize, timeToY, yToTime } from './gridMath'

describe('gridMath', () => {
  it('yToTime 15 dk\'ya yuvarlar', () => {
    expect(yToTime(48 * 9 + 20)).toBe('09:30')
    expect(yToTime(48 * 9)).toBe('09:00')
    expect(yToTime(99999)).toBe('23:45')
    expect(yToTime(-10)).toBe('00:00')
  })
  it('fitRange süreyi korur, en az 15 dk', () => {
    expect(fitRange(23 * 60 + 55, 60)).toEqual({ start: '22:59', end: '23:59' })
    expect(fitRange(23 * 60, 120)).toEqual({ start: '21:59', end: '23:59' })
    expect(fitRange(9 * 60, 60)).toEqual({ start: '09:00', end: '10:00' })
    expect(fitRange(23 * 60 + 59, 0)).toEqual({ start: '23:44', end: '23:59' })
  })
  it('timeToY', () => { expect(timeToY('07:00')).toBe(336); expect(DEFAULT_DURATION_MIN).toBe(60) })
  it('resize en az 15 dk ve 23:59 sınırı', () => {
    expect(resize('14:00', '15:00', -60)).toEqual({ start: '14:00', end: '14:15' })
    expect(resize('22:00', '23:00', 180)).toEqual({ start: '22:00', end: '23:59' })
    expect(resize('14:00', '15:00', 30)).toEqual({ start: '14:00', end: '15:30' })
  })
  it('layoutDay çakışanları yan yana koyar', () => {
    const r = layoutDay([{ id: 'a', start: '09:00', end: '10:00' }, { id: 'b', start: '09:30', end: '10:30' }, { id: 'c', start: '11:00', end: '12:00' }])
    expect(r.find((x) => x.id === 'a')).toEqual({ id: 'a', col: 0, cols: 2 })
    expect(r.find((x) => x.id === 'b')).toEqual({ id: 'b', col: 1, cols: 2 })
    expect(r.find((x) => x.id === 'c')).toEqual({ id: 'c', col: 0, cols: 1 })
  })
})
