import { IsInt, Max, Min } from 'class-validator';

export class ReorderImageDto {
  @IsInt()
  @Min(0)
  @Max(7)
  position: number;
}
