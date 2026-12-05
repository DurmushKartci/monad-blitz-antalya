import { Type } from 'class-transformer';
import { IsDefined, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
export class RegisterDto {
    @IsOptional()
    @IsString()
    @Matches(/^[1-9]\d*$/)
    marketId?: string;
    @IsEmail()
    @MaxLength(254)
    email!: string;
    @IsString()
    @MinLength(8)
    @MaxLength(72)
    password!: string;
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    name!: string;
}
export class LoginDto {
    @IsEmail()
    @MaxLength(254)
    email!: string;
    @IsString()
    @MaxLength(72)
    password!: string;
}
export class AmountDto {
    @IsString()
    @Matches(/^(0|[1-9]\d{0,76})$/)
    wei!: string;
    @IsNumber({
        allowNaN: false, allowInfinity: false
    })
    @Min(0)
    mon!: number;
}
export class SellRuleDto {
    @IsIn(['auto', 'manual'])
    mode!: 'auto' | 'manual';
    @IsNumber()
    @Min(0)
    @Max(100)
    sellPercent!: number;
    @IsDefined()
    @ValidateNested()
    @Type(() => AmountDto)
    minPrice!: AmountDto;
}
export class BuyRuleDto {
    @IsIn(['consumption', 'daily_target', 'off'])
    mode!: 'consumption' | 'daily_target' | 'off';
    @IsDefined()
    @ValidateNested()
    @Type(() => AmountDto)
    maxPrice!: AmountDto;
    @IsDefined()
    @ValidateNested()
    @Type(() => AmountDto)
    dailyBudget!: AmountDto;
    @IsDefined()
    @ValidateNested()
    @Type(() => AmountDto)
    deposit!: AmountDto;
    @IsInt()
    @Min(0)
    @Max(Number.MAX_SAFE_INTEGER)
    dailyTargetWh!: number;
}
export class PanelDto {
    @IsString()
    @MinLength(1)
    marketId!: string;
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    name!: string;
    @IsNumber()
    @Min(0.001)
    @Max(1000000)
    capacityKwp!: number;
    @IsDefined()
    @ValidateNested()
    @Type(() => SellRuleDto)
    rule!: SellRuleDto;
}
export class ConnectionDto {
    @IsString()
    @MinLength(1)
    marketId!: string;
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    name!: string;
    @IsIn(['home', 'shop', 'facility'])
    kind!: 'home' | 'shop' | 'facility';
    @IsDefined()
    @ValidateNested()
    @Type(() => BuyRuleDto)
    rule!: BuyRuleDto;
}
export class PanelRuleDto {
    @IsDefined()
    @ValidateNested()
    @Type(() => SellRuleDto)
    rule!: SellRuleDto;
}
export class ConnectionRuleDto {
    @IsDefined()
    @ValidateNested()
    @Type(() => BuyRuleDto)
    rule!: BuyRuleDto;
}
export class MarketIdDto {
    @IsString()
    @MinLength(1)
    marketId!: string;
}
export class SellDto extends MarketIdDto {
    @IsInt()
    @Min(1)
    @Max(Number.MAX_SAFE_INTEGER)
    wh!: number;
}
export class BuyDto extends SellDto {
    @IsDefined()
    @ValidateNested()
    @Type(() => AmountDto)
    maxUnitPrice!: AmountDto;
}
export class FundsDto {
    @IsString()
    @MinLength(1)
    connectionId!: string;
    @IsDefined()
    @ValidateNested()
    @Type(() => AmountDto)
    amount!: AmountDto;
}
export class RetireDto extends SellDto {
    @IsOptional()
    @IsString()
    connectionId?: string;
}
