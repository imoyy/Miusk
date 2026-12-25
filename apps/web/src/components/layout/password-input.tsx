import { useState } from 'react'
import EyeIcon from '~icons/material-symbols/visibility-outline-rounded'
import EyeOffIcon from '~icons/material-symbols/visibility-off-outline-rounded'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'

type PasswordInputProps = Omit<ComponentProps<typeof InputGroupInput>, 'type'>

export function PasswordInput({ className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)

  return (
    <InputGroup>
      <InputGroupInput
        className={className}
        type={visible ? 'text' : 'password'}
        {...props}
      />
      <InputGroupAddon align="inline-end">
        <Button
          aria-label={visible ? '隐藏密码' : '显示密码'}
          onClick={() => setVisible((prev) => !prev)}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          {visible ? (
            <EyeOffIcon aria-hidden="true" />
          ) : (
            <EyeIcon aria-hidden="true" />
          )}
        </Button>
      </InputGroupAddon>
    </InputGroup>
  )
}
