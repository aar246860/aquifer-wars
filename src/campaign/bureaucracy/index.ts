import { Arc } from './arc';
import { ArcField } from './ui/Field';
import { ArcScreens } from './ui/Screens';

/** Opens the second campaign with its own screens. */
export const arc = (): Arc => new Arc({ Screens: ArcScreens, Field: ArcField });
