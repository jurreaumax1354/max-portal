import type { DistrictProps } from "../districts";
import { CatalogDistrict } from "./CommerceDistrict";

export default function ShowroomDistrict(props: DistrictProps) {
  return <CatalogDistrict {...props} showroom />;
}
