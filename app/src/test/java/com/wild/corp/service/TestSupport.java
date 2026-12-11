package com.wild.corp.service;

import java.lang.reflect.Proxy;

final class TestSupport {
    private TestSupport() {}

    interface Invocation { Object call(String method, Object[] args) throws Throwable; }
    static void inject(Object target, String name, Object value) {
        try {
            var field = target.getClass().getDeclaredField(name);
            field.setAccessible(true);
            field.set(target, value);
        } catch (ReflectiveOperationException exception) {
            throw new AssertionError(exception);
        }
    }
    @SuppressWarnings("unchecked")
    static <T> T stub(Class<T> type, Invocation invocation) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type},
                (proxy, method, args) -> invocation.call(method.getName(), args));
    }
}
