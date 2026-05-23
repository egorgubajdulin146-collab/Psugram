package ru.psu.psugram.api.auth;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserAccountRepository extends JpaRepository<UserAccount, String> {
  Optional<UserAccount> findByPhone(String phone);

  @Query(value = "select * from user_accounts where phone = :storedPhone limit 1", nativeQuery = true)
  Optional<UserAccount> findByStoredPhone(@Param("storedPhone") String storedPhone);

  Optional<UserAccount> findByHandle(String handle);

  boolean existsByPhone(String phone);

  @Query(value = "select count(*) from user_accounts where phone = :storedPhone", nativeQuery = true)
  long countByStoredPhone(@Param("storedPhone") String storedPhone);

  boolean existsByHandle(String handle);

  long countByVerifiedTrue();

  long countByBannedTrue();

  @Query("""
    select u from UserAccount u
    where u.id <> :currentUserId
      and (
        lower(u.displayName) like lower(concat('%', :query, '%'))
        or lower(u.handle) like lower(concat('%', :query, '%'))
        or lower(u.id) like lower(concat('%', :query, '%'))
      )
    order by u.displayName asc
  """)
  java.util.List<UserAccount> searchUsers(@Param("currentUserId") String currentUserId, @Param("query") String query);

  @Query("""
    select u from UserAccount u
    where lower(u.displayName) like lower(concat('%', :query, '%'))
      or lower(u.handle) like lower(concat('%', :query, '%'))
      or lower(u.id) like lower(concat('%', :query, '%'))
    order by u.createdAt desc
  """)
  java.util.List<UserAccount> searchAllUsers(@Param("query") String query);
}
