import { ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { BlackHead, Card, T } from "@/lib/ui";
import { C } from "@/lib/theme";

export default function Legal() {
  const { k } = useLocalSearchParams<{ k?: string }>();
  const privacy = k === "privacy";
  return (
    <View style={{ flex: 1 }}>
      <BlackHead title={privacy ? "سياسة الخصوصية" : "الشروط والأحكام"} />
      <ScrollView contentContainerStyle={{ padding: 18 }}>
        <Card>
          <T w="b" style={{ color: C.red }}>سيُوضع النص النهائي بعد مراجعة المحامي.</T>
          <T style={{ color: "#555", lineHeight: 24 }}>
            {privacy
              ? "نستخدم اسمك ورقم موبايلك وعنوانك لتوصيل طلبك والتواصل معك بخصوصه فقط. لا نبيع بياناتك لأحد. يمكنك طلب حذف بياناتك من خدمة العملاء."
              : "الأسعار المعروضة تقريبية للأصناف التي تُوزن، والسعر النهائي يُحسب بالوزن الفعلي. يتم تأكيد الطلب من الفرع، وقد تتغيّر طريقة الدفع وقت الاستلام. الاسترجاع والشكاوى من صفحة الطلب أو خدمة العملاء."}
          </T>
        </Card>
      </ScrollView>
    </View>
  );
}
