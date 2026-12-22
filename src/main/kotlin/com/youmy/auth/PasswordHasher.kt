package com.youmy.auth

import at.favre.lib.crypto.bcrypt.BCrypt

interface PasswordHasher {
    fun hash(rawPassword: String): String
    fun verify(rawPassword: String, hash: String): Boolean
}

class BCryptPasswordHasher(cost: Int = 12) : PasswordHasher {
    private val effectiveCost = cost.coerceIn(4, 15)

    override fun hash(rawPassword: String): String =
        BCrypt.withDefaults().hashToString(effectiveCost, rawPassword.toCharArray())

    override fun verify(rawPassword: String, hash: String): Boolean =
        BCrypt.verifyer().verify(rawPassword.toCharArray(), hash).verified
}
