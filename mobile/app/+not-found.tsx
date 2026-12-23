import { Redirect } from "expo-router";

/** أي رابط مش معروف (زي فتح التطبيق من إشعار) يرجع للرئيسية بدل صفحة «Unmatched Route» */
export default function NotFound() {
  return <Redirect href="/" />;
}
