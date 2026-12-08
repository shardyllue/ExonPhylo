import { Children, Fragment, isValidElement, type ReactNode } from 'react';

export function isChildrenEmpty(children: ReactNode): boolean {
  const array = Children.toArray(children);

  if (array.length === 0) return true;

  // Передаем ожидаемый тип пропсов прямо в isValidElement
  if (array.length === 1 && isValidElement<{ children?: ReactNode }>(array[0])) {
    const element = array[0];
    
    if (element.type === Fragment) {
      return isChildrenEmpty(element.props.children);
    }
  }

  return false;
}
