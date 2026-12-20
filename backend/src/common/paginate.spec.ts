import { paginate, skipTake } from './paginate';

describe('paginate', () => {
  it('menghitung totalPages dengan pembulatan ke atas', () => {
    expect(paginate([1, 2], 15, 2, 10).meta).toEqual({
      page: 2,
      limit: 10,
      total: 15,
      totalPages: 2,
    });
    expect(paginate([], 0, 1, 10).meta.totalPages).toBe(0);
  });

  it('skipTake', () => {
    expect(skipTake(1, 10)).toEqual({ skip: 0, take: 10 });
    expect(skipTake(3, 5)).toEqual({ skip: 10, take: 5 });
  });
});
