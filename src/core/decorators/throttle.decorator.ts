import {
  THROTTLE_OPTIONS,
  THROTTLE_PROFILE,
} from '@common/constants/throttle.constant';
import { ThrottleOptions } from '@common/interfaces/throttle.interface';
import { ThrottleProfile } from '@common/types/throttle.type';
import { SetMetadata } from '@nestjs/common';

export const UseThrottleProfile = (profile: ThrottleProfile) =>
  SetMetadata(THROTTLE_PROFILE, profile);

export const UseThrottle = (options: ThrottleOptions) =>
  SetMetadata(THROTTLE_OPTIONS, options);
