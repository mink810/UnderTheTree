import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * Alert.alert 대체 — react-native-web에서는 Alert.alert가 아무 동작도 하지 않으므로
 * 웹에서는 window.alert / window.confirm으로 표시한다.
 *
 * 웹 동작:
 * - 버튼 없음 / 버튼 1개 → alert 후 해당 버튼 onPress
 * - 그 외 → confirm: 확인 = 첫 번째 non-cancel 버튼, 취소 = cancel 버튼
 */
export function appAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[]
): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  if (typeof window === 'undefined') {
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;

  if (!buttons || buttons.length === 0) {
    window.alert(text);
    return;
  }

  const cancel = buttons.find((b) => b.style === 'cancel');
  const actions = buttons.filter((b) => b !== cancel);

  if (actions.length === 0 || (actions.length === 1 && !cancel)) {
    window.alert(text);
    (actions[0] ?? cancel)?.onPress?.();
    return;
  }

  if (window.confirm(text)) {
    actions[0].onPress?.();
  } else {
    cancel?.onPress?.();
  }
}
